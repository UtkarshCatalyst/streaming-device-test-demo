package com.example.demostream

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Button
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors

/** Phone app. Every element a test needs has a tag, and the tags match the ids used on iOS and TV. */
class MainActivity : Activity() {
    private val main = Handler(Looper.getMainLooper())
    private val network = Executors.newSingleThreadExecutor()
    private lateinit var api: Api
    private lateinit var screen: LinearLayout
    private var onHome = true
    private var screenNumber = 0 // answers that arrive after the member has left a screen are dropped

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        api = Api(intent.getStringExtra("session") ?: "android")
        screen = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 96, 48, 48)
        }
        setContentView(ScrollView(this).apply {
            setBackgroundColor(Color.rgb(13, 27, 30))
            fitsSystemWindows = true
            addView(screen)
        })
        showHome()
    }

    override fun onDestroy() {
        super.onDestroy()
        main.removeCallbacksAndMessages(null)
        network.shutdownNow()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        @Suppress("DEPRECATION")
        if (onHome) super.onBackPressed() else showHome()
    }

    private fun showHome() {
        newScreen(home = true)
        load({ api.home() }, onError = ::showError) { rows ->
            rows.forEachIndexed { r, row ->
                screen.addView(text("row-title-$r", row.title, 20f))
                val line = LinearLayout(this)
                row.items.forEach { item ->
                    line.addView(button("tile-${item.id}", item.title) { if (item.live) showLive() else showDetails(item) })
                }
                screen.addView(HorizontalScrollView(this).apply { addView(line) })
            }
        }
    }

    private fun showError() {
        newScreen(home = true)
        screen.addView(text("error-message", "We could not load the home screen", 22f))
        screen.addView(button("retry-button", "Try again") { showHome() })
    }

    private fun showDetails(item: Api.Item) {
        newScreen()
        screen.addView(text("details-title", item.title, 30f))
        screen.addView(text(null, item.synopsis, 16f))
        load({ api.isSaved(item.id) }) { alreadySaved ->
            var saved = alreadySaved
            fun label() = if (saved) "Remove from My List" else "Add to My List"
            lateinit var save: Button
            save = button("mylist-button", label()) {
                val next = !saved
                load({ api.setSaved(item.id, next) }) {
                    saved = next
                    save.text = label()
                }
            }
            screen.addView(save)
        }
    }

    private fun showLive() {
        newScreen()
        val status = text("live-status", "", 16f)
        val score = text("live-score", "", 30f)
        val vote = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        listOf(status, score, vote).forEach(screen::addView)
        var voteShown = false
        val thisScreen = screenNumber

        fun refresh() {
            if (thisScreen != screenNumber) return
            load({ api.live() }) { live ->
                status.text = live.status
                score.text = live.score
                if (live.question != null && !voteShown) {
                    voteShown = true
                    vote.addView(text("vote-question", live.question, 20f))
                    live.options.forEachIndexed { i, option ->
                        vote.addView(button("vote-option-$i", option) {
                            load({ api.vote(option) }) { message ->
                                vote.removeAllViews()
                                vote.addView(text("vote-result", message, 20f))
                            }
                        })
                    }
                }
            }
            main.postDelayed(::refresh, POLL_MS)
        }
        refresh()
    }

    private fun newScreen(home: Boolean = false) {
        screenNumber += 1
        onHome = home
        screen.removeAllViews()
    }

    /** Runs work off the main thread, then shows the answer if the member is still on the same screen. */
    private fun <T> load(work: () -> T, onError: () -> Unit = {}, show: (T) -> Unit) {
        val thisScreen = screenNumber
        network.execute {
            val answer = runCatching(work)
            main.post {
                if (thisScreen == screenNumber && !isDestroyed) answer.fold(show) { onError() }
            }
        }
    }

    private fun text(id: String?, value: String, size: Float) = TextView(this).apply {
        tag = id
        text = value
        textSize = size
        setTextColor(Color.WHITE)
        setPadding(0, 24, 0, 16)
    }

    private fun button(id: String, label: String, onClick: (View) -> Unit) = Button(this).apply {
        tag = id
        text = label
        isAllCaps = false
        setOnClickListener(onClick)
    }

    private companion object { const val POLL_MS = 500L }
}
