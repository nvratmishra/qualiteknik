// News Lens for Google Play: a Trusted Web Activity that opens https://www.qualiteknik.site/lens full screen.
// The app itself is the web app; this shell gives it a Play Store listing, an icon, a splash screen and
// app notifications (web push alerts arrive as News Lens notifications).
plugins {
    id("com.android.application")
}

android {
    namespace = "site.qualiteknik.newslens"
    compileSdk = 35

    defaultConfig {
        applicationId = "site.qualiteknik.newslens"
        minSdk = 21
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        manifestPlaceholders["hostName"] = "www.qualiteknik.site"
        manifestPlaceholders["defaultUrl"] = "https://www.qualiteknik.site/lens"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
}
