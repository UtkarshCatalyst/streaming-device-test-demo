package com.example.demostream

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class UseCasesTest {

    @Before fun reset() = post("/test/reset")

    @Test fun uc01_findATitleAndSaveItToMyList() = Device().use { phone ->
        val uc = "UC-01"
        phone.check(uc, "home-rows", phone.rowTitles(), "Live now | Popular films | New series")

        phone.tap("tile-harbor-lights")
        phone.check(uc, "details-title", phone.text("details-title"), "Harbor Lights")

        phone.tap("mylist-button")
        phone.check(uc, "saved-label", phone.textBecomes("mylist-button", "Remove from My List"), "Remove from My List")
        post("/test/finish", JSONObject().put("useCase", uc))
    }

    @Test fun uc02_joinALiveEventAndVote() = Device().use { phone ->
        val uc = "UC-02"
        phone.tap("tile-cup-final")
        phone.check(uc, "before-start", phone.textBecomes("live-status", "UPCOMING"), "UPCOMING")

        post("/test/live", JSONObject().put("status", "LIVE"))
        phone.check(uc, "goes-live", phone.textBecomes("live-status", "LIVE"), "LIVE")

        post("/test/live", JSONObject().put("homeScore", 1))
        phone.check(uc, "score", phone.textBecomes("live-score", "Rivers 1 - 0 Comets"), "Rivers 1 - 0 Comets")

        val opened = System.currentTimeMillis()
        val poll = JSONObject().put("question", "Who wins tonight?").put("options", JSONArray(listOf("Rivers", "Comets")))
        post("/test/live", JSONObject().put("poll", poll))
        val question = phone.text("vote-question")
        val visibleMs = System.currentTimeMillis() - opened
        phone.check(uc, "vote-question", question, "Who wins tonight?")
        phone.record(uc, "vote-visible-ms", visibleMs)
        assertTrue("vote took $visibleMs ms to appear", visibleMs <= 5000)

        phone.tap("vote-option-0")
        phone.check(uc, "vote-result", phone.text("vote-result"), "Thanks, your vote is in")

        post("/test/live", JSONObject().put("status", "ENDED").put("poll", JSONObject.NULL))
        phone.check(uc, "ended", phone.textBecomes("live-status", "ENDED"), "ENDED")
        post("/test/finish", JSONObject().put("useCase", uc))
    }

    @Test fun uc03_recoverWhenTheHomeScreenFailsToLoad() {
        val uc = "UC-03"
        post("/test/fail-home", JSONObject().put("times", 1))
        Device().use { phone ->
            phone.check(uc, "error-message", phone.text("error-message"), "We could not load the home screen")

            phone.tap("retry-button")
            phone.check(uc, "after-retry", phone.rowTitles(), "Live now | Popular films | New series")
            post("/test/finish", JSONObject().put("useCase", uc))
        }
    }
}
