// Saca N fotogramas repartidos de un vídeo (.mov/.mp4) a JPG, sin ffmpeg (AVFoundation).
// Uso: swift fotogramas.swift <video> <carpeta-salida> [N=8]
// Los nombres con acentos o espacios raros (capturas de pantalla de macOS): copiar antes
// el vídeo a una ruta simple (cp ~/Desktop/*10.46.18*.mov /tmp/ref.mov).
import AVFoundation
import AppKit

let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1])
let out = args[2]
let n = args.count > 3 ? Int(args[3]) ?? 8 : 8
let asset = AVURLAsset(url: url)
let dur = CMTimeGetSeconds(asset.duration)
print("duración", dur)
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
gen.maximumSize = CGSize(width: 1280, height: 1280)
for i in 0..<n {
  let t = CMTime(seconds: dur * (Double(i) + 0.5) / Double(n), preferredTimescale: 600)
  if let cg = try? gen.copyCGImage(at: t, actualTime: nil) {
    let rep = NSBitmapImageRep(cgImage: cg)
    let data = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.85])!
    try! data.write(to: URL(fileURLWithPath: "\(out)/fotograma-\(i).jpg"))
    print("fotograma", i, cg.width, "×", cg.height)
  }
}
