# Preserve Capacitor plugins, bridge JS interfaces, and Android runtime entrypoints
-keep public class * extends com.getcapacitor.Plugin
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public *;
}
-keep public class com.getcapacitor.** { *; }
-keep public class com.capacitorjs.plugins.pushnotifications.** { *; }
-keep public class com.capacitorjs.plugins.haptics.** { *; }
-keep public class com.capacitorjs.plugins.localnotifications.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes SourceFile,LineNumberTable
