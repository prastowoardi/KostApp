import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { responsiveFont } from '../styles/theme';

export default function FetchErrorState({
    title,
    message,
    onRetry,
    onBack,
    centered = false,
    retryLabel = 'Coba Lagi',
    retryAccessibilityLabel,
    style,
}) {
    return (
        <View style={[styles.container, centered && styles.centered, style]}>
            <Ionicons name="cloud-offline-outline" size={52} color="#b91c1c" />
            <Text style={styles.title}>{title}</Text>
            {message ? <Text style={styles.subtitle}>{message}</Text> : null}
            {onRetry ? (
                <TouchableOpacity
                    onPress={onRetry}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={retryAccessibilityLabel || title}
                    style={styles.retryBtn}
                >
                    <Text style={styles.retryText}>{retryLabel}</Text>
                </TouchableOpacity>
            ) : null}
            {onBack ? (
                <TouchableOpacity
                    onPress={onBack}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel="Kembali"
                    style={styles.backBtn}
                >
                    <Text style={styles.backText}>Kembali</Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 80,
        paddingHorizontal: 24,
    },
    centered: {
        flex: 1,
        backgroundColor: '#f8fafc',
        paddingTop: 24,
        paddingBottom: 24,
    },
    title: {
        fontSize: responsiveFont(17),
        fontWeight: 'bold',
        color: '#1e293b',
        marginTop: 12,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: responsiveFont(14),
        color: '#64748b',
        textAlign: 'center',
        marginTop: 4,
    },
    retryBtn: {
        marginTop: 14,
        minHeight: 44,
        paddingHorizontal: 20,
        backgroundColor: '#1e3a8a',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    retryText: {
        color: '#ffffff',
        fontWeight: '700',
        fontSize: 14,
    },
    backBtn: {
        marginTop: 10,
        minHeight: 44,
        paddingHorizontal: 20,
        backgroundColor: '#e2e8f0',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    backText: {
        color: '#334155',
        fontWeight: '700',
        fontSize: 14,
    },
});
