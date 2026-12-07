// A starting point for one Expo (React Native) screen, wired to the generated tokens.ts. Copy it, rename it,
// and replace everything marked {{ }}. references/expo.md explains each part.
// - Colors come from colors[scheme] so dark mode follows the system; type sizes scale with the system font
//   size (never turn allowFontScaling off).
// - Reanimated springs come from motion.spring and follow Reduce Motion by default (ReduceMotion.System).
// - Every pressable has a role and a label, and at least a 44 pt / 48 dp hit area.
// - Loading, empty and error states are designed. Data comes from props; the app skill builds screens, not backends.
import type { ReactNode } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { colors, motion, radius, spacing, type } from '{{@/theme/tokens}}'

export type {{Item}} = { id: string; title: string; detail: string }
export type Load<T> = { kind: 'loading' } | { kind: 'empty' } | { kind: 'failed'; message: string } | { kind: 'loaded'; value: T }

export function {{Screen}}Screen({ state, onOpen, onRetry }: { state: Load<{{Item}}[]>; onOpen: (item: {{Item}}) => void; onRetry: () => void }) {
  const c = colors[useColorScheme() === 'dark' ? 'dark' : 'light']
  if (state.kind === 'loading') return <Centered bg={c.ground}><ActivityIndicator color={c.accent} accessibilityLabel="Loading" /></Centered>
  if (state.kind === 'empty') return <Centered bg={c.ground}><Text style={[type.body, { color: c.muted }]}>{'{{Nothing here yet}}'}</Text></Centered>
  if (state.kind === 'failed') {
    return (
      <Centered bg={c.ground}>
        <Text style={[type.body, { color: c.ink }]}>{state.message}</Text>
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Try again" style={[styles.button, { backgroundColor: c.accent }]}>
          <Text style={[type.label, { color: c.onAccent }]}>Try again</Text>
        </Pressable>
      </Centered>
    )
  }
  return (
    <FlatList
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ paddingHorizontal: spacing.margin }}
      data={state.value}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <Row item={item} onPress={() => onOpen(item)} />}
    />
  )
}

function Row({ item, onPress }: { item: {{Item}}; onPress: () => void }) {
  const c = colors[useColorScheme() === 'dark' ? 'dark' : 'light']
  const scale = useSharedValue(1)
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => { scale.value = withSpring(0.98, motion.spring.snap) }}
      onPressOut={() => { scale.value = withSpring(1, motion.spring.settle) }}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      accessibilityHint="{{Opens the details}}"
    >
      <Animated.View style={[styles.row, pressed]}>
        <Text style={[type.title, { color: c.ink }]}>{item.title}</Text>
        <Text style={[type.body, { color: c.muted }]}>{item.detail}</Text>
      </Animated.View>
    </Pressable>
  )
}

function Centered({ bg, children }: { bg: string; children: ReactNode }) {
  return <View style={[styles.centered, { backgroundColor: bg }]}>{children}</View>
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.m, padding: spacing.margin },
  row: { minHeight: 48, paddingVertical: spacing.s, gap: spacing.xs },
  button: { minHeight: 48, minWidth: 48, paddingHorizontal: spacing.m, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
})
