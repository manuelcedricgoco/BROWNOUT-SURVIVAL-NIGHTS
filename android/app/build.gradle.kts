// A shell around the live site, without code of its own. See docs/DEPLOYMENT.md, "The Android app".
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
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
        }
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
