package uz.phoneadmin.app

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.ActivityCompat
import androidx.lifecycle.LifecycleOwner
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class MainActivity : Activity(), LifecycleOwner {
    private lateinit var pairing: PairingManager
    private lateinit var api: ApiClient
    private lateinit var info: TextView
    private lateinit var exec: CommandExecutor
    private lateinit var camera: CameraHelper
    private val h = Handler(Looper.getMainLooper())
    private var polling = true
    private var pendingCmd: JSONObject? = null
    private var pendingDevice: Pair<String, String>? = null

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        pairing = PairingManager(this)
        api = ApiClient()
        exec = CommandExecutor(this)
        camera = CameraHelper(this, this)

        val l = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(40, 40, 40, 40)
        }
        info = TextView(this).apply {
            textSize = 16f
            text = "PhoneAdmin\nTekshirilmoqda..."
        }
        val btn = Button(this).apply {
            text = "Pairing"
            setOnClickListener { pair() }
        }
        l.addView(info)
        l.addView(btn)
        setContentView(l)

        val perms = arrayOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.READ_SMS,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.READ_CALL_LOG,
            Manifest.permission.READ_EXTERNAL_STORAGE,
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO
        )
        ActivityCompat.requestPermissions(this, perms, 100)

        if (pairing.isPaired) startPoll() else info.text = "Pairing tugmasini bosing"
    }

    private fun pair() {
        info.text = "Pairing..."
        api.pair(Build.MODEL, Build.VERSION.RELEASE, pairing.deviceId) { r ->
            runOnUiThread {
                if (r?.optBoolean("ok") == true) {
                    pairing.deviceId = r.getString("deviceId")
                    pairing.token = r.getString("token")
                    info.text = "Tayyor: ${pairing.deviceId}"
                    startPoll()
                } else info.text = "Xato. Internetni tekshiring."
            }
        }
    }

    private fun startPoll() {
        polling = true
        val id = pairing.deviceId ?: return
        val tok = pairing.token ?: return
        h.post(object : Runnable {
            override fun run() {
                if (!polling) return
                api.poll(id, tok) { r ->
                    if (r?.optBoolean("ok") == true) r.optJSONObject("command")?.let { handle(id, tok, it) }
                    h.postDelayed(this, 3000)
                }
            }
        })
    }

    private fun handle(id: String, tok: String, cmd: JSONObject) {
        val cid = cmd.optString("id")
        val name = cmd.optString("command")
        val args = cmd.optJSONObject("args")

        when (name) {
            "screenshot" -> doScreenshot(id, tok, cid)
            "screen" -> doStartScreen(id, tok, cid)
            "stop_screen" -> {
                stopService(Intent(this, ScreenService::class.java))
                api.result(id, tok, cid, "Ekran to‘xtatildi")
            }
            "backcam" -> doCamera(id, tok, cid, false)
            "frontcam" -> doCamera(id, tok, cid, true)
            "livevideo" -> doLiveVideo(id, tok, cid)
            "record" -> {
                startForegroundService(Intent(this, RecordingService::class.java))
                api.result(id, tok, cid, "Audio yozish boshlandi. /stop_record bilan to‘xtating.")
            }
            "stop_record" -> doStopRecord(id, tok, cid)
            "stop_location" -> api.result(id, tok, cid, "Joylashuv kuzatuvi to‘xtatildi")
            "upload" -> api.result(id, tok, cid, "Fayl tanlash Android picker orqali. Hozircha /download ishlaydi.")
            "download" -> doDownload(id, tok, cid, args)
            "block" -> api.result(id, tok, cid, "Device Owner rejimi kerak. Oddiy ilova sifatida bloklab bo‘lmaydi.")
            "unblock" -> api.result(id, tok, cid, "Device Owner rejimi kerak.")
            "notifications" -> {
                val list = NotificationListener.recent
                api.result(
                    id, tok, cid,
                    if (list.isEmpty()) "Bildirishnoma yo‘q yoki ruxsat berilmagan"
                    else list.take(20).joinToString("\n")
                )
            }
            else -> api.result(id, tok, cid, exec.execute(name, args))
        }
    }

    private fun doScreenshot(id: String, tok: String, cid: String) {
        if (!ScreenService.isReady()) {
            pendingCmd = JSONObject().put("id", cid).put("cmd", "screenshot")
            pendingDevice = id to tok
            val mpm = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            startActivityForResult(mpm.createScreenCaptureIntent(), 200)
            api.result(id, tok, cid, "⚠️ Ekran ruxsatini tasdiqlang. Keyin qayta /screenshot yuboring.")
            return
        }
        val b64 = ScreenService.instance?.capture()
        if (b64 != null) api.result(id, tok, cid, "IMG:$b64")
        else api.result(id, tok, cid, "Skrinshot olinmadi")
    }

    private fun doStartScreen(id: String, tok: String, cid: String) {
        if (ScreenService.isReady()) {
            api.result(id, tok, cid, "Ekran allaqachon tayyor. /screenshot ishlating.")
            return
        }
        pendingDevice = id to tok
        pendingCmd = JSONObject().put("id", cid).put("cmd", "screen")
        val mpm = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        startActivityForResult(mpm.createScreenCaptureIntent(), 200)
        api.result(id, tok, cid, "⚠️ Ekran ruxsatini tasdiqlang. Keyin /screenshot ishlaydi.")
    }

    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        super.onActivityResult(req, res, data)
        if (req == 200 && res == RESULT_OK && data != null) {
            val i = Intent(this, ScreenService::class.java).apply {
                putExtra("code", res)
                putExtra("data", data)
            }
            startForegroundService(i)
        }
    }

    private fun doCamera(id: String, tok: String, cid: String, front: Boolean) {
        if (ActivityCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED
        ) {
            api.result(id, tok, cid, "Kamera ruxsati kerak. Ilovani ochib ruxsat bering.")
            return
        }
        camera.capture(front) { b64 ->
            if (b64 != null) api.result(id, tok, cid, "IMG:$b64")
            else api.result(id, tok, cid, "Kamera xatosi")
        }
    }

    private fun doLiveVideo(id: String, tok: String, cid: String) {
        val frames = mutableListOf<String>()
        var count = 0
        fun take() {
            camera.capture(false) { b64 ->
                if (b64 != null) frames.add(b64)
                count++
                if (count < 3) h.postDelayed({ take() }, 1000)
                else {
                    if (frames.isEmpty()) api.result(id, tok, cid, "Kadr olinmadi")
                    else api.result(id, tok, cid, "IMG_MULTI:${JSONArray(frames).toString()}")
                }
            }
        }
        take()
    }

    private fun doStopRecord(id: String, tok: String, cid: String) {
        stopService(Intent(this, RecordingService::class.java))
        h.postDelayed({
            val dir = filesDir
            val last = dir.listFiles { f -> f.name.startsWith("rec_") }
                ?.maxByOrNull { it.lastModified() }
            if (last != null && last.exists()) {
                val b64 = Base64.encodeToString(last.readBytes(), Base64.NO_WRAP)
                api.result(id, tok, cid, "AUD:$b64|${last.name}")
            } else api.result(id, tok, cid, "Yozuv fayli topilmadi")
        }, 800)
    }

    private fun doDownload(id: String, tok: String, cid: String, args: JSONObject?) {
        val url = args?.optString("raw")?.trim()
        if (url.isNullOrEmpty()) {
            api.result(id, tok, cid, "URL kerak: /download https://...")
            return
        }
        Thread {
            try {
                val conn = java.net.URL(url).openConnection()
                conn.connectTimeout = 10000
                val bytes = conn.getInputStream().readBytes()
                val name = url.substringAfterLast("/").ifEmpty { "file.bin" }
                val f = File(getExternalFilesDir(null), name)
                f.writeBytes(bytes)
                api.result(id, tok, cid, "Yuklandi: ${f.absolutePath}\nHajm: ${bytes.size / 1024} KB")
            } catch (e: Exception) {
                api.result(id, tok, cid, "Xato: ${e.message}")
            }
        }.start()
    }

    override fun onDestroy() {
        polling = false
        super.onDestroy()
    }
}
