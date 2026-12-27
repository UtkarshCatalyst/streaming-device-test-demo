import XCTest

/// Drives the phone app through touch, the way a member does.
final class Device {
    static let session = "ios"
    private static let server = "http://localhost:4600"
    private let app = XCUIApplication()

    init() {
        app.launchEnvironment["SESSION"] = Device.session
        app.launch()
    }

    /// Sends a command to the test half of the mock server and waits for the answer.
    static func post(_ path: String, _ body: [String: Any] = [:]) throws {
        try send(path, JSONSerialization.data(withJSONObject: body))
    }

    private static func send(_ path: String, _ body: Data, query: String = "") throws {
        var request = URLRequest(url: URL(string: "\(server)\(path)?session=\(session)\(query)")!)
        request.httpMethod = "POST"
        request.httpBody = body
        var status = 0
        let done = DispatchSemaphore(value: 0)
        URLSession.shared.dataTask(with: request) { _, response, _ in
            status = (response as? HTTPURLResponse)?.statusCode ?? 0
            done.signal()
        }.resume()
        _ = done.wait(timeout: .now() + 30)
        guard status == 200 else { throw URLError(.badServerResponse) }
    }

    private func element(_ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    func tap(_ id: String) {
        XCTAssertTrue(element(id).waitForExistence(timeout: 15), "\(id) never appeared")
        element(id).tap()
    }

    /// Waits for the element, then returns its text.
    func text(_ id: String) -> String {
        XCTAssertTrue(element(id).waitForExistence(timeout: 15), "\(id) never appeared")
        return element(id).label
    }

    /// Waits for the text, then returns what is on screen, so a wrong value is reported and not only a timeout.
    func textBecomes(_ id: String, _ expected: String) -> String {
        let matches = NSPredicate(format: "exists == true AND label == %@", expected)
        _ = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: matches, object: element(id))], timeout: 10)
        return text(id)
    }

    func rowTitles() -> String {
        _ = text("row-title-0")
        let titles = app.staticTexts.matching(NSPredicate(format: "identifier BEGINSWITH 'row-title-'"))
        return titles.allElementsBoundByIndex.map(\.label).joined(separator: " | ")
    }

    /// Checks a value and records it for the independent review.
    func check(_ useCase: String, _ step: String, _ actual: String, _ expected: String) throws {
        try record(useCase, step, actual)
        XCTAssertEqual(actual, expected, "\(useCase) \(step)")
    }

    func record(_ useCase: String, _ step: String, _ actual: Any) throws {
        try Device.post("/test/evidence", ["useCase": useCase, "step": step, "actual": actual])
        try Device.send("/test/screenshot", XCUIScreen.main.screenshot().pngRepresentation, query: "&name=\(useCase)-\(step)")
        // Slow down when a person is watching. See --watch in scripts/run.js.
        if ProcessInfo.processInfo.environment["WATCH"] == "1" { Thread.sleep(forTimeInterval: 1.5) }
    }
}
