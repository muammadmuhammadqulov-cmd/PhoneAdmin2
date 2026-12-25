
package com.phoneadmin

import android.app.Activity
import android.os.Bundle
import android.os.Build
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Button
import android.widget.Toast
import android.view.Gravity
import okhttp3.*
import java.io.IOException

class MainActivity : Activity() {

    private val serverUrl = "https://phoneadmin2.onrender.com"
    private val client = OkHttpClient()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(30, 30, 30, 30)
        }

        val title = TextView(this).apply {
            text = "PhoneAdmin"
            textSize = 28f
        }

        val info = TextView(this).apply {
            text = """
                Qurilma: ${Build.MODEL}
                Android: ${Build.VERSION.RELEASE}
                Holat: Tayyor
            """.trimIndent()
            textSize = 17f
        }

        val button = Button(this).apply {
            text = "Serverni tekshirish"
            setOnClickListener {
                checkServer(info)
            }
        }

        layout.addView(title)
        layout.addView(info)
        layout.addView(button)

        setContentView(layout)
    }

    private fun checkServer(info: TextView) {
        val request = Request.Builder()
            .url("$serverUrl/api/status")
            .get()
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                runOnUiThread {
                    info.text = "Serverga ulanib bo‘lmadi"
                }
            }

            override fun onResponse(call: Call, response: Response) {
                response.use {
                    runOnUiThread {
                        info.text = if (it.isSuccessful) {
                            "Server: ONLINE\nQurilma: ${Build.MODEL}"
                        } else {
                            "Server xatosi: ${it.code}"
                        }
                    }
                }
            }
        })
    }
}
