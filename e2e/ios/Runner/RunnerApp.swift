import SwiftUI

/// Hôte vide exigé par Xcode pour une cible de tests d'interface.
/// Les tests pilotent l'app Praktis installée, par son identifiant.
@main
struct RunnerApp: App {
    var body: some Scene { WindowGroup { Text("Praktis E2E") } }
}
