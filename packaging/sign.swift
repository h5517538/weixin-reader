import Foundation
import CryptoKit

let fm = FileManager.default
let dir = fm.homeDirectoryForCurrentUser.appendingPathComponent(".weixin-reader-signing")
let file = dir.appendingPathComponent("release.key")
let args = CommandLine.arguments
if args.count == 2 && args[1] == "init" {
    try fm.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
    if !fm.fileExists(atPath:file.path) {
        let key = Curve25519.Signing.PrivateKey()
        try key.rawRepresentation.write(to:file,options:.withoutOverwriting)
        try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:file.path)
    }
}
let key = try Curve25519.Signing.PrivateKey(rawRepresentation:Data(contentsOf:file))
if args.count == 2 && args[1] == "init" {
    print(key.publicKey.rawRepresentation.base64EncodedString())
} else {
    guard args.count == 4 else {fatalError("swift packaging/sign.swift VERSION MIN_BUILD OUTPUT")}
    let root = URL(fileURLWithPath:fm.currentDirectoryPath).appendingPathComponent("web")
    let names = try fm.contentsOfDirectory(atPath:root.path).filter{["html","css","js","svg"].contains(($0 as NSString).pathExtension)}
    var files:[String:String]=[:]
    for name in names { files[name] = try String(contentsOf:root.appendingPathComponent(name),encoding:.utf8) }
    let payload = try JSONSerialization.data(withJSONObject:["version":args[1],"minimumBuild":Int(args[2])!,"files":files],options:.sortedKeys)
    let sig = try key.signature(for:payload)
    let envelope = try JSONSerialization.data(withJSONObject:["payload":payload.base64EncodedString(),"signature":sig.base64EncodedString()],options:.sortedKeys)
    try envelope.write(to:URL(fileURLWithPath:args[3]),options:.atomic)
}
