#if os(macOS)
import Foundation
import Darwin
import NoSpeakerCore

/// The selected file can be on slow storage. Open and inspect the same
/// descriptor, reject special files, and enforce the byte cap during reads.
public enum VoiceMarketCatalogFile {
    public enum Failure: Error, Equatable, Sendable {
        case notFile, cannotOpen, notRegular, cannotRead
    }
    public static func load(_ url: URL) throws -> VoiceMarketCatalog {
        try Task.checkCancellation()
        guard url.isFileURL else { throw Failure.notFile }
        let fd = url.withUnsafeFileSystemRepresentation { path in
            guard let path else { return Int32(-1) }
            return Darwin.open(path, O_RDONLY | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC)
        }
        guard fd >= 0 else { throw Failure.cannotOpen }
        defer { _ = Darwin.close(fd) }
        var info = stat()
        guard fstat(fd, &info) == 0, (info.st_mode & S_IFMT) == S_IFREG else { throw Failure.notRegular }
        let limit = 1024 * 1024
        guard info.st_size >= 0, info.st_size <= Int64(limit) else { throw VoiceMarketCatalog.Failure.oversized }
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 64 * 1024)
        while true {
            try Task.checkCancellation()
            let count = min(buffer.count, limit + 1 - data.count)
            let n = buffer.withUnsafeMutableBytes { Darwin.read(fd, $0.baseAddress, count) }
            if n < 0 {
                if errno == EINTR { continue }
                throw Failure.cannotRead
            }
            if n == 0 { break }
            data.append(contentsOf: buffer.prefix(n))
            guard data.count <= limit else { throw VoiceMarketCatalog.Failure.oversized }
        }
        try Task.checkCancellation()
        return try VoiceMarketCatalog.decode(data)
    }
}
#endif
