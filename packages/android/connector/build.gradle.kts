import org.gradle.testing.jacoco.plugins.JacocoTaskExtension

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
    id("maven-publish")
    id("signing")
}

android {
    namespace = "app.quiltt.connector"
    // Compile against 34 to match the app modules and the platform preinstalled on CI runners.
    // 33 is not on the runner image, so every build downloaded it (~60 MB) and failed outright
    // when the download was corrupt.
    compileSdk = 34

    defaultConfig {
        // Support down to Android 8.0 (API level 26)
        minSdk = 26

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        consumerProguardFiles("consumer-rules.pro")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            enableUnitTestCoverage = true
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    kotlinOptions {
        jvmTarget = "1.8"
    }
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all { test ->
                // Robolectric loads the SDK classes through its own sandbox classloader, which
                // has no code-source location. AGP skips those classes by default, so every
                // Robolectric-backed test was invisible to JaCoCo and the coverage report showed
                // 0% for the classes those tests exist to cover.
                //
                // The JDK's generated reflection accessors are also location-less; instrumenting
                // them breaks class loading (`NoClassDefFoundError:
                // jdk/internal/reflect/GeneratedSerializationConstructorAccessor1`), so they
                // stay excluded.
                test.extensions.configure(JacocoTaskExtension::class.java) {
                    isIncludeNoLocationClasses = true
                    excludes = listOf("jdk.internal.*")
                }

                // Use locally installed Android SDK when available (e.g. CI runners)
                // to avoid Robolectric downloading framework JARs from Maven at test time.
                val sdkRoot = System.getenv("ANDROID_SDK_ROOT") ?: System.getenv("ANDROID_HOME")
                if (sdkRoot != null) {
                    test.jvmArgs(
                        "-Drobolectric.dependency.repo.id=local",
                        "-Drobolectric.dependency.repo.dir=$sdkRoot",
                    )
                }
            }
        }
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.12.2")
    // Runs the injected options script in tests; Robolectric's WebView executes no JavaScript.
    testImplementation("org.mozilla:rhino:1.7.15.1")
    androidTestImplementation("androidx.test.ext:junit:1.1.5")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.1")
    
    // Direct dependencies to fix security vulnerabilities in transitive dependencies
    implementation("org.bouncycastle:bcprov-jdk18on:1.87")
    implementation("io.netty:netty-codec:4.1.142.Final")
    implementation("io.netty:netty-codec-http:4.1.142.Final")
    implementation("io.netty:netty-codec-http2:4.1.142.Final")
    implementation("io.netty:netty-handler:4.1.142.Final")
    implementation("io.netty:netty-handler-proxy:4.1.142.Final")
    implementation("org.jetbrains.kotlin:kotlin-stdlib:2.1.0")

    // Deliberately not overridden here: Robolectric pins conscrypt-openjdk-uber
    // 2.5.2 and uses it as its TLS stack when it downloads the
    // `android-all-instrumented` jar from Maven Central on a cold runner.
    // Forcing 2.10.0 (as an automated security bump once did) makes that
    // handshake fail on Linux with `InvalidAlgorithmParameterException` from
    // OpenSSLXDHKeyPairGenerator, which breaks `connector:test` on any runner
    // without a Robolectric cache — including release-mobile.yml. The
    // dependency is test-only, so it never ships to consumers.
}

publishing {
    publications {
        register<MavenPublication>("connector") {
            groupId = "io.quiltt"
            artifactId = "connector"
            version = "6.3.3"

            pom {
                name.set("Quiltt Connector")
                description.set("Quiltt Connector Android SDK")
                url.set("https://www.quiltt.dev/connector/sdk/android")

                organization {
                    name.set("Quiltt, Inc.")
                    url.set("https://www.quiltt.io/")
                }

                licenses {
                    license {
                        name.set("The MIT License (MIT)")
                        url.set("http://www.opensource.org/licenses/mit-license.php")
                    }
                }

                developers {
                    developer {
                        name.set("Quiltt, Inc.")
                        url.set("https://www.quiltt.io/")
                    }
                }

                scm {
                    connection.set("scm:git:github.com/quiltt/quiltt-sdks.git")
                    developerConnection.set("scm:git:ssh://github.com/quiltt/quiltt-sdks.git")
                    url.set("https://github.com/quiltt/quiltt-sdks/tree/main/packages/android/connector")
                }
            }

            afterEvaluate {
                artifact(tasks.named("bundleReleaseAar"))
            }
        } // io.quiltt:connector:VERSION
    }
    repositories {
        maven {
            name = "LocalStaging"
            url = uri("${rootProject.layout.buildDirectory.get()}/local-staging")
        }
    }
}

signing {
    useInMemoryPgpKeys(
        System.getenv("ANDROID_SIGNING_KEY_ID"),
        System.getenv("ANDROID_SIGNING_KEY"),
        System.getenv("ANDROID_SIGNING_PASSWORD"))
    sign(publishing.publications["connector"])
}