package com.example.demostream

import android.content.Intent
import android.graphics.Bitmap
import android.widget.TextView
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.espresso.Espresso.onView
import androidx.test.espresso.action.ViewActions.click
import androidx.test.espresso.action.ViewActions.scrollTo
import androidx.test.espresso.matcher.ViewMatchers.withTagValue
import androidx.test.platform.app.InstrumentationRegistry
import org.hamcrest.Matchers.`is`
import org.json.JSONObject
import org.junit.Assert.assertEquals
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

const val SESSION = "android"
private const val SERVER = "http://10.0.2.2:4600"
private const val WAIT_MS = 10_000L

/** Sends a command to the test half of the mock server. */
fun post(path: String, body: JSONObject = JSONObject()) = send(path, body.toString().toByteArray())

private fun send(path: String, body: ByteArray, query: String = "") {
    val connection = URL("$SERVER$path?session=$SESSION$query").openConnection() as HttpURLConnection
    connection.requestMethod = "POST"
    connection.doOutput = true
    connection.outputStream.use { it.write(body) }
    check(connection.responseCode == 200) { "$path answered ${connection.responseCode}" }
    connection.disconnect()
}

/** Drives the phone app through touch, the way a member does. */
class Device : AutoCloseable {
    private val scenario: ActivityScenario<MainActivity> = ActivityScenario.launch(
        Intent(ApplicationProvider.getApplicationContext(), MainActivity::class.java).putExtra("session", SESSION)
    )

    override fun close() = scenario.close()

    fun tap(id: String) {
        text(id)
        onView(withTagValue(`is`(id))).perform(scrollTo(), click())
    }

    /** Waits for the element, then returns its text. */
    fun text(id: String): String = waitFor({ it != null }) { read(id) } ?: throw AssertionError("$id never appeared")

    /** Waits for the text, then returns what is on screen, so a wrong value is reported and not only a timeout. */
    fun textBecomes(id: String, expected: String): String =
        waitFor({ it == expected }) { read(id) } ?: throw AssertionError("$id never appeared")

    fun rowTitles(): String {
        text("row-title-0")
        return generateSequence(0) { it + 1 }.map { read("row-title-$it") }.takeWhile { it != null }.joinToString(" | ")
    }

    /** Checks a value and records it for the independent review. */
    fun check(useCase: String, step: String, actual: String, expected: String) {
        record(useCase, step, actual)
        assertEquals("$useCase $step", expected, actual)
    }

    fun record(useCase: String, step: String, actual: Any) {
        post("/test/evidence", JSONObject().put("useCase", useCase).put("step", step).put("actual", actual))
        val png = ByteArrayOutputStream()
        InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot()
            ?.compress(Bitmap.CompressFormat.PNG, 100, png)
        send("/test/screenshot", png.toByteArray(), "&name=$useCase-$step")
        // Slow down when a person is watching. See --watch in scripts/run.js.
        if (InstrumentationRegistry.getArguments().getString("watch") == "1") Thread.sleep(1500)
    }

    private fun read(id: String): String? {
        var value: String? = null
        scenario.onActivity { activity ->
            value = activity.window.decorView.findViewWithTag<TextView>(id)?.text?.toString()
        }
        return value
    }

    private fun waitFor(done: (String?) -> Boolean, look: () -> String?): String? {
        val end = System.currentTimeMillis() + WAIT_MS
        var value = look()
        while (!done(value) && System.currentTimeMillis() < end) {
            Thread.sleep(50)
            value = look()
        }
        return value
    }
}
