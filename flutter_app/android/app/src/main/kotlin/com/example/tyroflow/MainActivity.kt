package com.example.tyroflow

import android.Manifest
import android.content.pm.PackageManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private var microphoneResult: MethodChannel.Result? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "tyroflow/microphone")
            .setMethodCallHandler { call, result ->
                when {
                    call.method != "request" -> result.notImplemented()
                    checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
                        PackageManager.PERMISSION_GRANTED -> result.success(true)
                    microphoneResult != null -> result.success(false)
                    else -> {
                        microphoneResult = result
                        requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 824)
                    }
                }
            }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 824) {
            microphoneResult?.success(grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED)
            microphoneResult = null
        }
    }
}
