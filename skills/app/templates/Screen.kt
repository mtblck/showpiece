// A starting point for one Jetpack Compose screen, wired to the generated Tokens.kt. Copy it, rename it, and
// replace everything marked {{ }}. references/compose.md explains each part.
// - Colors come from MaterialTheme.colorScheme (Tokens.LightScheme / DarkScheme), type from Tokens.Type in sp.
// - Compose animations follow the system "Remove animations" setting; the signature still gets a calm version.
// - Every tappable thing has a role and a label, and a 48 dp target.
// - Loading, empty and error states are designed. Data comes from a sample in the preview.
package {{com.example.app}}.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.clickable
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import {{com.example.app}}.theme.Tokens

data class {{Item}}(val id: String, val title: String, val detail: String)

sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data object Empty : Load<Nothing>
    data class Failed(val message: String) : Load<Nothing>
    data class Loaded<T>(val value: T) : Load<T>
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun {{Screen}}Screen(state: Load<List<{{Item}}>>, onOpen: ({{Item}}) -> Unit = {}, onAdd: () -> Unit = {}, onRetry: () -> Unit = {}) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("{{Title}}", style = Tokens.Type.title) },
                actions = { IconButton(onClick = onAdd) { Icon(Icons.Filled.Add, contentDescription = "{{Add an item}}") } },
            )
        },
        containerColor = MaterialTheme.colorScheme.background,
    ) { padding ->
        // State changes cross-fade; with "Remove animations" on, Compose skips straight to the end.
        AnimatedContent(state, transitionSpec = { fadeIn(tween(Tokens.Motion.baseMs)) togetherWith fadeOut(tween(Tokens.Motion.quickMs)) }, label = "state") { s ->
            when (s) {
                Load.Loading -> Centered(padding) { CircularProgressIndicator() }
                Load.Empty -> Centered(padding) { Text("{{Nothing here yet}}", style = Tokens.Type.body) }
                is Load.Failed -> Centered(padding) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Tokens.Spacing.m)) {
                        Text(s.message, style = Tokens.Type.body)
                        Button(onClick = onRetry) { Text("Try again", style = Tokens.Type.label) }
                    }
                }
                is Load.Loaded -> LazyColumn(contentPadding = padding) {
                    items(s.value, key = { it.id }) { item -> Row(item) { onOpen(item) } }
                }
            }
        }
    }
}

@Composable
private fun Row(item: {{Item}}, onClick: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clickable(role = Role.Button, onClickLabel = "{{Open}}", onClick = onClick)
            .padding(horizontal = Tokens.Spacing.margin, vertical = Tokens.Spacing.s),
        verticalArrangement = Arrangement.spacedBy(Tokens.Spacing.xs),
    ) {
        Text(item.title, style = Tokens.Type.title, color = MaterialTheme.colorScheme.onBackground)
        Text(item.detail, style = Tokens.Type.body, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun Centered(padding: PaddingValues, content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { content() }
}

@Preview
@Composable
private fun LoadedPreview() = MaterialTheme(colorScheme = Tokens.LightScheme) {
    {{Screen}}Screen(Load.Loaded(listOf({{Item}}("1", "{{A real-looking title}}", "{{A real-looking detail}}"))))
}

@Preview
@Composable
private fun DarkErrorPreview() = MaterialTheme(colorScheme = Tokens.DarkScheme) {
    {{Screen}}Screen(Load.Failed("{{The message a person would see}}"))
}
