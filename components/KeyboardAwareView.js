import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, useWindowDimensions, View } from 'react-native';

// Handles Android edge-to-edge keyboard insets without double-padding legacy adjustResize windows.
export default function KeyboardAwareView({
    style,
    children,
    behavior = Platform.OS === 'ios' ? 'padding' : undefined,
    keyboardVerticalOffset = 0,
    enabled = true,
}) {
    const { width: windowWidth } = useWindowDimensions();
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [layoutHeight, setLayoutHeight] = useState(0);
    const restingHeightRef = useRef(0);
    const restingWidthRef = useRef(windowWidth);
    const keyboardHeightRef = useRef(0);

    useEffect(() => {
        if (!enabled || Platform.OS !== 'android') {
            keyboardHeightRef.current = 0;
            setKeyboardHeight(0);
            return;
        }

        const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
            const height = event?.endCoordinates?.height || 0;
            keyboardHeightRef.current = height;
            setKeyboardHeight(height);
        });
        const hideSub = Keyboard.addListener('keyboardDidHide', () => {
            keyboardHeightRef.current = 0;
            setKeyboardHeight(0);
        });

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, [enabled]);

    if (Platform.OS !== 'android') {
        return (
            <KeyboardAvoidingView
                behavior={behavior}
                keyboardVerticalOffset={keyboardVerticalOffset}
                enabled={enabled}
                style={style}
            >
                {children}
            </KeyboardAvoidingView>
        );
    }

    const sameOrientation = restingWidthRef.current === windowWidth;
    const osResized =
        sameOrientation &&
        keyboardHeight > 0 &&
        restingHeightRef.current > 0 &&
        restingHeightRef.current - layoutHeight > keyboardHeight * 0.5;
    const androidPadding = enabled && keyboardHeight > 0 && !osResized ? keyboardHeight : 0;

    return (
        <View
            style={[style, androidPadding > 0 && { paddingBottom: androidPadding }]}
            onLayout={(event) => {
                const height = event.nativeEvent.layout.height;
                if (keyboardHeightRef.current === 0 || restingWidthRef.current !== windowWidth) {
                    restingHeightRef.current = height;
                    restingWidthRef.current = windowWidth;
                }
                setLayoutHeight(height);
            }}
        >
            {children}
        </View>
    );
}
