package com.example.demostream

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Talks to the mock server. 10.0.2.2 is how an Android emulator reaches the computer it runs on. */
class Api(private val session: String, private val server: String = "http://10.0.2.2:4600") {

    data class Item(val id: String, val title: String, val synopsis: String, val live: Boolean)
    data class Row(val title: String, val items: List<Item>)
    data class Live(val status: String, val score: String, val question: String?, val options: List<String>)

    fun home(): List<Row> = call("/api/home").getJSONArray("rows").objects().map { row ->
        Row(row.getString("title"), row.getJSONArray("items").objects().map {
            Item(it.getString("id"), it.getString("title"), it.getString("synopsis"), it.optBoolean("live"))
        })
    }

    fun isSaved(id: String): Boolean {
        val ids = call("/api/mylist").getJSONArray("ids")
        return (0 until ids.length()).any { ids.getString(it) == id }
    }

    fun setSaved(id: String, saved: Boolean) {
        call("/api/mylist", JSONObject().put("id", id).put("saved", saved))
    }

    fun live(): Live {
        val json = call("/api/live")
        val poll = json.optJSONObject("poll")
        val options = poll?.getJSONArray("options")
        return Live(
            status = json.getString("status"),
            score = "${json.getString("home")} ${json.getInt("homeScore")} - ${json.getInt("awayScore")} ${json.getString("away")}",
            question = poll?.getString("question"),
            options = options?.let { o -> (0 until o.length()).map(o::getString) } ?: emptyList(),
        )
    }

    fun vote(option: String): String =
        call("/api/live/vote", JSONObject().put("option", option).put("member", session)).getString("message")

    private fun call(path: String, body: JSONObject? = null): JSONObject {
        val connection = URL("$server$path?session=$session").openConnection() as HttpURLConnection
        connection.connectTimeout = 5000
        connection.readTimeout = 5000
        try {
            if (body != null) {
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            if (connection.responseCode != 200) throw IOException("HTTP ${connection.responseCode}")
            return JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        } finally {
            connection.disconnect()
        }
    }

    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map(::getJSONObject)
}
