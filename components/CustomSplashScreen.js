import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import {
    Animated,
    Easing,
    Image,
    StatusBar,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getAppVersionLabel } from "../helpers/otaHelper";

const PROGRESS_WIDTH = 120;
const MIN_DISPLAY_MS = 850;
const EXIT_DURATION_MS = 320;

export default function CustomSplashScreen({
    ready = true,
    skipExitFade = false,
    reduceMotion = false,
    motionReady = true,
    onExitStart,
    onFinish,
}) {
    const { width } = useWindowDimensions();
    const insets = useSafeAreaInsets();

    const [minTimeReached, setMinTimeReached] = useState(false);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.9)).current;
    const slideTextAnim = useRef(new Animated.Value(12)).current;
    const haloScaleAnim = useRef(new Animated.Value(0.86)).current;
    const progressAnim = useRef(new Animated.Value(0)).current;
    const containerFade = useRef(new Animated.Value(1)).current;

    const exitingRef = useRef(false);
    const reduceMotionRef = useRef(reduceMotion);
    const skipExitFadeRef = useRef(skipExitFade);
    const onExitStartRef = useRef(onExitStart);
    const onFinishRef = useRef(onFinish);
    reduceMotionRef.current = reduceMotion;
    skipExitFadeRef.current = skipExitFade;
    onExitStartRef.current = onExitStart;
    onFinishRef.current = onFinish;

    useEffect(() => {
        if (!motionReady) return;

        let entranceAnim = null;
        if (reduceMotion) {
            fadeAnim.setValue(1);
            scaleAnim.setValue(1);
            slideTextAnim.setValue(0);
            haloScaleAnim.setValue(1);
            progressAnim.setValue(1);
        } else {
            entranceAnim = Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 500,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    friction: 7,
                    tension: 50,
                    useNativeDriver: true,
                }),
                Animated.timing(slideTextAnim, {
                    toValue: 0,
                    duration: 500,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.timing(haloScaleAnim, {
                    toValue: 1,
                    duration: 650,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.timing(progressAnim, {
                    toValue: 1,
                    duration: 750,
                    easing: Easing.inOut(Easing.quad),
                    useNativeDriver: true,
                }),
            ]);
            entranceAnim.start();
        }

        const timer = setTimeout(() => setMinTimeReached(true), reduceMotion ? 200 : MIN_DISPLAY_MS);
        return () => {
            clearTimeout(timer);
            entranceAnim?.stop();
        };
    }, [motionReady, reduceMotion, fadeAnim, scaleAnim, slideTextAnim, haloScaleAnim, progressAnim]);

    useEffect(() => {
        if (!ready || !minTimeReached || exitingRef.current) return;
        exitingRef.current = true;
        onExitStartRef.current?.();

        if (reduceMotionRef.current || skipExitFadeRef.current) {
            containerFade.setValue(0);
            onFinishRef.current?.();
            return;
        }

        const exitAnim = Animated.timing(containerFade, {
            toValue: 0,
            duration: EXIT_DURATION_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
        });
        exitAnim.start(({ finished }) => {
            if (finished) onFinishRef.current?.();
        });
        return () => {
            exitAnim.stop();
        };
    }, [ready, minTimeReached, containerFade]);

    // Use translateX instead of width so the progress fill stays on the native UI thread.
    const progressTranslateX = progressAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-PROGRESS_WIDTH, 0],
    });

    const glowSize = Math.min(width * 0.8, 420);

    return (
        <Animated.View style={[styles.container, { opacity: containerFade }]}>
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <LinearGradient
                colors={["#090d16", "#0f172a", "#1e293b"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.8, y: 1 }}
                style={StyleSheet.absoluteFillObject}
            />

            <View
                style={[
                    styles.ambientGlowTop,
                    {
                        width: glowSize,
                        height: glowSize,
                        borderRadius: glowSize / 2,
                    },
                ]}
            />

            <View style={styles.centerWrap}>
                <View style={styles.logoWrap}>
                    <Animated.View
                        style={[
                            styles.haloRing,
                            {
                                transform: [{ scale: haloScaleAnim }],
                                opacity: fadeAnim,
                            },
                        ]}
                    />

                    <Animated.View
                        style={[
                            styles.logoContainer,
                            {
                                opacity: fadeAnim,
                                transform: [{ scale: scaleAnim }],
                            },
                        ]}
                    >
                        <Image
                            source={require("../assets/serrata.png")}
                            style={styles.logoImage}
                            resizeMode="contain"
                            accessibilityLabel="Logo Serrata Kost"
                        />
                    </Animated.View>
                </View>

                <Animated.View
                    style={[
                        styles.textWrap,
                        {
                            opacity: fadeAnim,
                            transform: [{ translateY: slideTextAnim }],
                        },
                    ]}
                >
                    <Text style={styles.brandTitle}>Serrata Kost</Text>
                    <Text style={styles.tagline}>Modern Living</Text>
                </Animated.View>

                <Animated.View
                    style={[styles.progressTrack, { opacity: fadeAnim }]}
                    accessibilityRole="progressbar"
                    accessibilityLabel="Memuat aplikasi"
                >
                    <Animated.View
                        style={[
                            styles.progressFill,
                            { transform: [{ translateX: progressTranslateX }] },
                        ]}
                    />
                </Animated.View>
            </View>

            <Animated.View
                style={[
                    styles.footerWrap,
                    {
                        opacity: fadeAnim,
                        bottom: Math.max(insets.bottom + 24, 32),
                    },
                ]}
            >
                <Text style={styles.footerTagline}>Kenyamanan Tempat Tinggal Anda</Text>
                <Text style={styles.footerVersion}>v{getAppVersionLabel()}</Text>
            </Animated.View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
        zIndex: 9999,
        backgroundColor: "#0f172a",
    },
    ambientGlowTop: {
        position: "absolute",
        top: -80,
        left: -60,
        backgroundColor: "rgba(37, 99, 235, 0.14)",
    },
    centerWrap: {
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 24,
    },
    logoWrap: {
        width: 140,
        height: 140,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 20,
    },
    haloRing: {
        position: "absolute",
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: "rgba(56, 189, 248, 0.1)",
        borderWidth: 1.5,
        borderColor: "rgba(56, 189, 248, 0.28)",
    },
    logoContainer: {
        width: 110,
        height: 110,
        borderRadius: 34,
        backgroundColor: "#ffffff",
        justifyContent: "center",
        alignItems: "center",
        shadowColor: "#38bdf8",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.28,
        shadowRadius: 18,
        elevation: 10,
        borderWidth: 1.5,
        borderColor: "rgba(255, 255, 255, 0.9)",
        overflow: "hidden",
    },
    logoImage: {
        width: "82%",
        height: "82%",
    },
    textWrap: {
        alignItems: "center",
    },
    brandTitle: {
        fontSize: 30,
        fontWeight: "800",
        color: "#ffffff",
        letterSpacing: 0.8,
        textAlign: "center",
    },
    tagline: {
        color: "#cbd5e1",
        fontSize: 13,
        fontWeight: "500",
        letterSpacing: 0.2,
        marginTop: 6,
        textAlign: "center",
    },
    progressTrack: {
        width: PROGRESS_WIDTH,
        height: 4,
        backgroundColor: "rgba(255, 255, 255, 0.14)",
        borderRadius: 2,
        marginTop: 32,
        overflow: "hidden",
    },
    progressFill: {
        width: PROGRESS_WIDTH,
        height: "100%",
        backgroundColor: "#38bdf8",
        borderRadius: 2,
    },
    footerWrap: {
        position: "absolute",
        alignItems: "center",
    },
    footerTagline: {
        color: "#94a3b8",
        fontSize: 12,
        fontWeight: "500",
        letterSpacing: 0.2,
    },
    footerVersion: {
        color: "#94a3b8",
        fontSize: 12,
        fontWeight: "600",
        marginTop: 4,
    },
});
