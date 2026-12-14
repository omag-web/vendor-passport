# OMAG 50th app: R8 rules.
# Capacitor and every plugin ship their own keep rules; these are a safety net for the parts that the
# web pages reach by name through the bridge, and for the QR scanner screen.

-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.plugins.** { *; }
-keep class io.ionic.libs.** { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# The bridge exposes Java methods to the WebView.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Readable line numbers in Play crash reports.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

-dontwarn org.jetbrains.annotations.**
-dontwarn javax.annotation.**
