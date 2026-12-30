import { StatusBar } from "expo-status-bar";
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { isSupabaseConfigured } from "./src/lib/supabase";

const saffron = "#F28C28";
const green = "#138A45";
const navy = "#17345C";

export default function App() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topLine}>
          <View style={styles.logoMark}>
            <View style={styles.logoLens}>
              <View style={styles.logoDot} />
            </View>
          </View>
          <Text style={styles.brand}>
            <Text style={styles.brandBharat}>Bharat</Text>
            <Text style={styles.brandGram}>Gram</Text>
          </Text>
        </View>

        <View style={styles.hero}>
          <View style={styles.flagWash}>
            <View style={styles.flagSaffron} />
            <View style={styles.flagWhite}>
              <View style={styles.chakra}>
                <View style={styles.chakraCore} />
              </View>
            </View>
            <View style={styles.flagGreen} />
          </View>

          <Text style={styles.eyebrow}>MADE FOR INDIA · OPEN TO THE WORLD</Text>
          <Text style={styles.headline}>
            Your voice.{"\n"}Your people.{"\n"}
            <Text style={styles.headlineAccent}>Your BharatGram.</Text>
          </Text>
          <Text style={styles.description}>
            A place to express yourself, discover your community and grow
            together.
          </Text>
        </View>

        <View style={styles.promiseCard}>
          <Text style={styles.promiseTitle}>A new way to connect</Text>
          <View style={styles.promiseRow}>
            <PromiseItem icon="✦" title="Create" />
            <PromiseItem icon="↗" title="Share" />
            <PromiseItem icon="◎" title="Connect" />
            <PromiseItem icon="₹" title="Earn" />
          </View>
        </View>

        <View style={styles.statusCard}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isSupabaseConfigured ? green : saffron }
            ]}
          />
          <View style={styles.statusCopy}>
            <Text style={styles.statusTitle}>Mobile foundation</Text>
            <Text style={styles.statusDescription}>
              {isSupabaseConfigured
                ? "Supabase settings are present. Native sign-in is the next build stage."
                : "Ready for setup. Supabase app credentials will be added securely for development."}
            </Text>
          </View>
        </View>

        <Text style={styles.footer}>
          CREATE  ·  SHARE  ·  CONNECT  ·  EARN
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function PromiseItem({ icon, title }: { icon: string; title: string }) {
  return (
    <View style={styles.promiseItem}>
      <Text style={styles.promiseIcon}>{icon}</Text>
      <Text style={styles.promiseLabel}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFDF8"
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 30
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11
  },
  logoMark: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: saffron,
    borderWidth: 2,
    borderColor: green
  },
  logoLens: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  logoDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#FFFFFF"
  },
  brand: {
    fontSize: 25,
    fontWeight: "900",
    letterSpacing: -1
  },
  brandBharat: {
    color: saffron
  },
  brandGram: {
    color: green
  },
  hero: {
    alignItems: "center",
    paddingTop: 38
  },
  flagWash: {
    width: "100%",
    height: 116,
    borderRadius: 25,
    overflow: "hidden",
    marginBottom: 28,
    backgroundColor: "#FFFFFF"
  },
  flagSaffron: {
    flex: 1,
    backgroundColor: "#F6A04D"
  },
  flagWhite: {
    flex: 1,
    backgroundColor: "#FFFDF8",
    alignItems: "center",
    justifyContent: "center"
  },
  flagGreen: {
    flex: 1,
    backgroundColor: "#69B982"
  },
  chakra: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderColor: navy,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  chakraCore: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: navy
  },
  eyebrow: {
    color: green,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
    textAlign: "center"
  },
  headline: {
    marginTop: 16,
    color: "#17243A",
    fontSize: 39,
    lineHeight: 45,
    fontWeight: "900",
    letterSpacing: -1.5,
    textAlign: "center"
  },
  headlineAccent: {
    color: saffron
  },
  description: {
    maxWidth: 310,
    marginTop: 15,
    color: "#657184",
    fontSize: 15,
    lineHeight: 23,
    textAlign: "center"
  },
  promiseCard: {
    marginTop: 34,
    padding: 19,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F1E9DC"
  },
  promiseTitle: {
    color: "#1B2B43",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 18
  },
  promiseRow: {
    flexDirection: "row",
    justifyContent: "space-between"
  },
  promiseItem: {
    alignItems: "center",
    gap: 7
  },
  promiseIcon: {
    color: green,
    fontSize: 22,
    fontWeight: "800"
  },
  promiseLabel: {
    color: "#687486",
    fontSize: 11,
    fontWeight: "700"
  },
  statusCard: {
    marginTop: 17,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    padding: 15,
    borderRadius: 17,
    backgroundColor: "#F5F8F4"
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginTop: 5
  },
  statusCopy: {
    flex: 1
  },
  statusTitle: {
    color: "#25364C",
    fontSize: 13,
    fontWeight: "800"
  },
  statusDescription: {
    color: "#687486",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4
  },
  footer: {
    marginTop: 28,
    textAlign: "center",
    color: "#8B948F",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.3
  }
});