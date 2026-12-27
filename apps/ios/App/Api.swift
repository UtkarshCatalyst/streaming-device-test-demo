import Foundation

struct Item: Decodable, Identifiable, Hashable {
    let id: String
    let title: String
    let synopsis: String
    let live: Bool?
}

struct Row: Decodable {
    let title: String
    let items: [Item]
}

struct Poll: Decodable, Equatable {
    let question: String
    let options: [String]
}

struct Live: Decodable {
    let status: String
    let home: String
    let away: String
    let homeScore: Int
    let awayScore: Int
    let poll: Poll?
    var score: String { "\(home) \(homeScore) - \(awayScore) \(away)" }
}

/// Talks to the mock server. A simulator shares the Mac's network, so localhost works.
struct Api {
    static let shared = Api()
    private let server = "http://localhost:4600"
    private let session = ProcessInfo.processInfo.environment["SESSION"] ?? "ios"

    private struct Home: Decodable { let rows: [Row] }
    private struct MyList: Decodable { let ids: [String] }
    private struct Reply: Decodable { let message: String }

    func home() async throws -> [Row] {
        let home: Home = try await call("/api/home")
        return home.rows
    }

    func isSaved(_ id: String) async throws -> Bool {
        let list: MyList = try await call("/api/mylist")
        return list.ids.contains(id)
    }

    func setSaved(_ id: String, _ saved: Bool) async throws {
        let _: MyList = try await call("/api/mylist", body: ["id": id, "saved": saved])
    }

    func live() async throws -> Live { try await call("/api/live") }

    func vote(_ option: String) async throws -> String {
        let reply: Reply = try await call("/api/live/vote", body: ["option": option, "member": session])
        return reply.message
    }

    private func call<T: Decodable>(_ path: String, body: [String: Any]? = nil) async throws -> T {
        var request = URLRequest(url: URL(string: "\(server)\(path)?session=\(session)")!)
        if let body {
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(T.self, from: data)
    }
}
