// Film encoder for the Solana Stories exports, on macOS's own AVFoundation (no ffmpeg on this machine).
//
//   mp4enc encode <out.mp4> <fps> <width> <height> <bitsPerSecond>
//       Reads frames from stdin, each a 4-byte big-endian length then a PNG, and writes them as H.264 High
//       profile at exactly one frame per 1/fps (frame i at i/fps), BT.709-tagged.
//   mp4enc mux <video.mp4> <audio.m4a> <out.mp4>
//       Puts the AAC track beside the H.264 track without re-encoding either (trimmed to the video's length),
//       with the index at the front of the file so it starts playing before it has fully downloaded.
//   mp4enc probe <file.mp4>
//       Prints JSON: every track's codec and timing, the video decoded end to end (frame count, largest
//       gap between frames), and the audio's peak, RMS and first sound.
//   mp4enc frame <file.mp4> <seconds> <out.png>
//       Writes the decoded frame at that time, exactly as a player shows it.
//
// render-mp4.mjs builds this on first use (swiftc -O mp4enc.swift -o mp4enc; needs the Xcode command line tools).

import AVFoundation
import Foundation
import ImageIO

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write((msg + "\n").data(using: .utf8)!)
  exit(1)
}

/// Exactly n bytes from stdin, or nil at a clean end of stream.
func read(_ n: Int) -> Data? {
  var data = Data()
  while data.count < n {
    let chunk = FileHandle.standardInput.readData(ofLength: n - data.count)
    if chunk.isEmpty {
      if data.isEmpty { return nil }
      fail("stdin ended inside a frame")
    }
    data.append(chunk)
  }
  return data
}

func encode(out: String, fps: Int32, w: Int, h: Int, bps: Int) {
  let url = URL(fileURLWithPath: out)
  try? FileManager.default.removeItem(at: url)
  guard let writer = try? AVAssetWriter(outputURL: url, fileType: .mp4) else { fail("cannot create \(out)") }
  let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: w,
    AVVideoHeightKey: h,
    AVVideoColorPropertiesKey: [
      AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
      AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
      AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
    ],
    AVVideoCompressionPropertiesKey: [
      AVVideoAverageBitRateKey: bps,
      AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
      AVVideoH264EntropyModeKey: AVVideoH264EntropyModeCABAC,
      AVVideoMaxKeyFrameIntervalKey: Int(fps) * 2,
      AVVideoExpectedSourceFrameRateKey: Int(fps),
      AVVideoAllowFrameReorderingKey: true,
    ],
  ])
  input.expectsMediaDataInRealTime = false
  let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: w,
    kCVPixelBufferHeightKey as String: h,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
  ])
  guard writer.canAdd(input) else { fail("cannot add the video input") }
  writer.add(input)
  guard writer.startWriting() else { fail("startWriting: \(writer.error?.localizedDescription ?? "?")") }
  writer.startSession(atSourceTime: .zero)
  let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
  var i: Int64 = 0
  while let head = read(4) {
    let n = head.withUnsafeBytes { Int(UInt32(bigEndian: $0.loadUnaligned(as: UInt32.self))) }
    guard let png = read(n), let src = CGImageSourceCreateWithData(png as CFData, nil),
      let img = CGImageSourceCreateImageAtIndex(src, 0, nil)
    else { fail("frame \(i) is not a PNG") }
    guard img.width == w, img.height == h else { fail("frame \(i) is \(img.width)x\(img.height), not \(w)x\(h)") }
    while !input.isReadyForMoreMediaData { usleep(1000) }
    guard let pool = adaptor.pixelBufferPool else { fail("no pixel buffer pool: \(writer.error?.localizedDescription ?? "?")") }
    var made: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
    guard let pb = made else { fail("no pixel buffer for frame \(i)") }
    CVPixelBufferLockBaseAddress(pb, [])
    guard let g = CGContext(
      data: CVPixelBufferGetBaseAddress(pb), width: w, height: h, bitsPerComponent: 8,
      bytesPerRow: CVPixelBufferGetBytesPerRow(pb), space: srgb,
      bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    else { fail("no bitmap context") }
    g.interpolationQuality = .none
    g.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
    CVPixelBufferUnlockBaseAddress(pb, [])
    guard adaptor.append(pb, withPresentationTime: CMTime(value: i, timescale: fps)) else {
      fail("append frame \(i): \(writer.error?.localizedDescription ?? "?")")
    }
    i += 1
  }
  input.markAsFinished()
  writer.endSession(atSourceTime: CMTime(value: i, timescale: fps))
  let done = DispatchSemaphore(value: 0)
  writer.finishWriting { done.signal() }
  done.wait()
  guard writer.status == .completed else { fail("finishWriting: \(writer.error?.localizedDescription ?? "?")") }
  print("{\"frames\":\(i)}")
}

func mux(video: String, audio: String, out: String) {
  let v = AVURLAsset(url: URL(fileURLWithPath: video))
  let a = AVURLAsset(url: URL(fileURLWithPath: audio))
  guard let vt = v.tracks(withMediaType: .video).first else { fail("no video track in \(video)") }
  guard let at = a.tracks(withMediaType: .audio).first else { fail("no audio track in \(audio)") }
  let comp = AVMutableComposition()
  let dur = vt.timeRange.duration
  do {
    let cv = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
    try cv.insertTimeRange(CMTimeRange(start: .zero, duration: dur), of: vt, at: .zero)
    cv.preferredTransform = vt.preferredTransform
    let ca = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
    try ca.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(at.timeRange.duration, dur)), of: at, at: .zero)
  } catch { fail("compose: \(error.localizedDescription)") }
  let url = URL(fileURLWithPath: out)
  try? FileManager.default.removeItem(at: url)
  guard let ex = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetPassthrough) else { fail("no export session") }
  ex.outputURL = url
  ex.outputFileType = .mp4
  ex.shouldOptimizeForNetworkUse = true
  let done = DispatchSemaphore(value: 0)
  ex.exportAsynchronously { done.signal() }
  done.wait()
  guard ex.status == .completed else { fail("export: \(ex.error?.localizedDescription ?? "?")") }
  print("{\"muxed\":true}")
}

func fourCC(_ c: FourCharCode) -> String {
  String(bytes: [24, 16, 8, 0].map { UInt8((c >> $0) & 0xff) }, encoding: .ascii) ?? "?"
}

func probe(_ path: String) {
  let asset = AVURLAsset(url: URL(fileURLWithPath: path))
  var tracks: [[String: Any]] = []
  for t in asset.tracks {
    var d: [String: Any] = ["type": t.mediaType.rawValue, "seconds": CMTimeGetSeconds(t.timeRange.duration), "kbps": Int(t.estimatedDataRate / 1000)]
    if let fd = t.formatDescriptions.first {
      let f = fd as! CMFormatDescription
      d["codec"] = fourCC(CMFormatDescriptionGetMediaSubType(f))
      if t.mediaType == .audio, let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(f)?.pointee {
        d["rate"] = asbd.mSampleRate
        d["channels"] = asbd.mChannelsPerFrame
      }
      if t.mediaType == .video, let ext = CMFormatDescriptionGetExtensions(f) as? [String: Any] {
        d["primaries"] = ext[kCVImageBufferColorPrimariesKey as String] as? String ?? "untagged"
        if let atoms = ext["SampleDescriptionExtensionAtoms"] as? [String: Any], let avcC = atoms["avcC"] as? Data, avcC.count > 3 {
          d["profile"] = [66: "Baseline", 77: "Main", 100: "High"][Int(avcC[1])] ?? "\(avcC[1])"
          d["level"] = Double(avcC[3]) / 10
        }
      }
    }
    guard let reader = try? AVAssetReader(asset: asset) else { fail("no reader") }
    if t.mediaType == .video {
      d["fps"] = t.nominalFrameRate
      d["size"] = "\(Int(t.naturalSize.width))x\(Int(t.naturalSize.height))"
      let o = AVAssetReaderTrackOutput(track: t, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
      reader.add(o)
      reader.startReading()
      var n = 0
      var last = CMTime.invalid
      var maxGap = 0.0
      while let sb = o.copyNextSampleBuffer() {
        let pts = CMSampleBufferGetPresentationTimeStamp(sb)
        if last.isValid { maxGap = max(maxGap, CMTimeGetSeconds(CMTimeSubtract(pts, last))) }
        last = pts
        n += 1
      }
      d["decodedFrames"] = n
      d["maxFrameGap"] = maxGap
      d["decodeOK"] = reader.status == .completed
    } else if t.mediaType == .audio {
      let o = AVAssetReaderTrackOutput(track: t, outputSettings: [
        AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 32, AVLinearPCMIsFloatKey: true,
        AVLinearPCMIsNonInterleaved: false, AVLinearPCMIsBigEndianKey: false,
      ])
      reader.add(o)
      reader.startReading()
      var peak: Float = 0
      var sum = 0.0
      var count = 0
      var first = -1.0
      var rate = 48000.0
      var channels = 2
      while let sb = o.copyNextSampleBuffer() {
        if let f = CMSampleBufferGetFormatDescription(sb), let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(f)?.pointee {
          rate = asbd.mSampleRate
          channels = Int(asbd.mChannelsPerFrame)
        }
        guard let block = CMSampleBufferGetDataBuffer(sb) else { continue }
        var len = 0
        var ptr: UnsafeMutablePointer<Int8>?
        CMBlockBufferGetDataPointer(block, atOffset: 0, lengthAtOffsetOut: nil, totalLengthOut: &len, dataPointerOut: &ptr)
        guard let p = ptr else { continue }
        let n = len / 4
        p.withMemoryRebound(to: Float.self, capacity: n) { s in
          for k in 0..<n {
            let x = abs(s[k])
            if x > peak { peak = x }
            if first < 0 && x > 0.003 { first = Double(count + k) / Double(channels) / rate }
            sum += Double(x * x)
          }
        }
        count += n
      }
      d["peak"] = peak
      d["rmsDb"] = count > 0 ? 10 * log10(sum / Double(count)) : -999
      d["firstSoundAt"] = first
      d["decodeOK"] = reader.status == .completed
    }
    tracks.append(d)
  }
  let json: [String: Any] = ["seconds": CMTimeGetSeconds(asset.duration), "tracks": tracks]
  let data = try! JSONSerialization.data(withJSONObject: json, options: [.sortedKeys])
  print(String(data: data, encoding: .utf8)!)
}

/// The decoded frame at t seconds, as a PNG: what a player shows, for comparing against the canvas.
func frame(_ path: String, _ t: Double, _ out: String) {
  let gen = AVAssetImageGenerator(asset: AVURLAsset(url: URL(fileURLWithPath: path)))
  gen.requestedTimeToleranceBefore = .zero
  gen.requestedTimeToleranceAfter = .zero
  guard let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 6000), actualTime: nil) else { fail("no frame at \(t)") }
  guard let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: out) as CFURL, "public.png" as CFString, 1, nil) else { fail("cannot write \(out)") }
  CGImageDestinationAddImage(dest, img, nil)
  guard CGImageDestinationFinalize(dest) else { fail("cannot write \(out)") }
  print("{\"frame\":\"\(out)\"}")
}

let args = CommandLine.arguments
switch args.count > 1 ? args[1] : "" {
case "frame" where args.count == 5:
  frame(args[2], Double(args[3])!, args[4])
case "encode" where args.count == 7:
  encode(out: args[2], fps: Int32(args[3])!, w: Int(args[4])!, h: Int(args[5])!, bps: Int(args[6])!)
case "mux" where args.count == 5:
  mux(video: args[2], audio: args[3], out: args[4])
case "probe" where args.count == 3:
  probe(args[2])
default:
  fail("usage: mp4enc encode <out.mp4> <fps> <w> <h> <bps> | mux <video.mp4> <audio.m4a> <out.mp4> | probe <file.mp4> | frame <file.mp4> <seconds> <out.png>")
}
