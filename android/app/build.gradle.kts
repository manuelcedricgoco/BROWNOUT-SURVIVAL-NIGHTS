// A shell around the live site. Only the test version has code, which writes down how the start goes. See docs/DEPLOYMENT.md, "The Android app".
plugins {
    id("com.android.application")
}

android {
    namespace = "com.brownoutnights.app"
    compileSdk = 36

    defaultConfig {
        // Can never change after the first upload to Google Play.
        applicationId = "com.brownoutnights.app"
        // Older versions stop an app with a see-through start that fixes its orientation.
        minSdk = 28
        targetSdk = 36
        // Google Play wants a higher number for every upload.
        versionCode = 2
        versionName = "0.1.1"
    }

    buildTypes {
        debug {
            manifestPlaceholders["launcher"] = ".WatchedLauncherActivity"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            manifestPlaceholders["launcher"] =
                "com.google.androidbrowserhelper.trusted.LauncherActivity"
        }
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
