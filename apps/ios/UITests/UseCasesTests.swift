import XCTest

final class UseCasesTests: XCTestCase {

    override func setUpWithError() throws {
        continueAfterFailure = false
        try Device.post("/test/reset")
    }

    func testUC01FindATitleAndSaveItToMyList() throws {
        let uc = "UC-01"
        let phone = Device()
        try phone.check(uc, "home-rows", phone.rowTitles(), "Live now | Popular films | New series")

        phone.tap("tile-harbor-lights")
        try phone.check(uc, "details-title", phone.text("details-title"), "Harbor Lights")

        phone.tap("mylist-button")
        try phone.check(uc, "saved-label", phone.textBecomes("mylist-button", "Remove from My List"), "Remove from My List")
        try Device.post("/test/finish", ["useCase": uc])
    }

    func testUC02JoinALiveEventAndVote() throws {
        let uc = "UC-02"
        let phone = Device()
        phone.tap("tile-cup-final")
        try phone.check(uc, "before-start", phone.textBecomes("live-status", "UPCOMING"), "UPCOMING")

        try Device.post("/test/live", ["status": "LIVE"])
        try phone.check(uc, "goes-live", phone.textBecomes("live-status", "LIVE"), "LIVE")

        try Device.post("/test/live", ["homeScore": 1])
        try phone.check(uc, "score", phone.textBecomes("live-score", "Rivers 1 - 0 Comets"), "Rivers 1 - 0 Comets")

        let opened = Date()
        try Device.post("/test/live", ["poll": ["question": "Who wins tonight?", "options": ["Rivers", "Comets"]]])
        let question = phone.text("vote-question")
        let visibleMs = Int(Date().timeIntervalSince(opened) * 1000)
        try phone.check(uc, "vote-question", question, "Who wins tonight?")
        try phone.record(uc, "vote-visible-ms", visibleMs)
        XCTAssertLessThanOrEqual(visibleMs, 5000)

        phone.tap("vote-option-0")
        try phone.check(uc, "vote-result", phone.text("vote-result"), "Thanks, your vote is in")

        try Device.post("/test/live", ["status": "ENDED", "poll": NSNull()])
        try phone.check(uc, "ended", phone.textBecomes("live-status", "ENDED"), "ENDED")
        try Device.post("/test/finish", ["useCase": uc])
    }

    func testUC03RecoverWhenTheHomeScreenFailsToLoad() throws {
        let uc = "UC-03"
        try Device.post("/test/fail-home", ["times": 1])
        let phone = Device()
        try phone.check(uc, "error-message", phone.text("error-message"), "We could not load the home screen")

        phone.tap("retry-button")
        try phone.check(uc, "after-retry", phone.rowTitles(), "Live now | Popular films | New series")
        try Device.post("/test/finish", ["useCase": uc])
    }
}
