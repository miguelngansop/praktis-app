import XCTest

/// Exploration guidée : modification du contexte jusqu'à la V2, puis navigation (retours,
/// fermetures, gestes). Chaque étape laisse une capture ; un élément absent n'arrête pas tout,
/// il est consigné (arbre d'accessibilité) pour analyse.
final class Explore: XCTestCase {
    static let d = Driver()
    var d: Driver { Self.d }

    override func setUp() {
        NoIdleWait.install()
        continueAfterFailure = true
        d.app.activate()
    }

    func test1_Start() {
        d.wait(d.el("onboarding"), 90, "accueil")
        if d.exists("onboarding-next", 2) { d.tap("Passer") }
        d.pause(0.8)
        d.tap("onboarding-start")
        d.type("sign-in-email", "e2e+clerk_test@example.com")
        d.tap("sign-in-send")
        d.type("sign-in-code", "000000")
        d.wait(d.el("home"), 30, "accueil connecté")
    }

    func test2_ContextEditing() {
        d.tap("tab-create")
        d.wait(d.el("create-context"), 10, "contexte")
        d.tap("context-type")
        d.type("context-input", "Lundi je présente mon projet à mon équipe.")
        d.shot("ctx-saisie")
        d.soft("Terminer")
        d.pause(0.6)
        d.shot("ctx-apres-terminer")
        // Toucher le texte l'ouvre en saisie (plus besoin de viser « Modifier »).
        if d.soft("context-text") {
            d.pause(0.6)
            d.shot("ctx-touche-pour-modifier")
            d.el("context-input").typeText(" C'est une app pour apprendre l'anglais.")
            d.soft("Terminer")
        }
        if d.soft("Reformuler") {
            d.pause(1)
            d.shot("ctx-reformulation-en-cours")
            _ = d.el("context-generate").waitForExistence(timeout: 30)
            d.pause(1.5)
            d.shot("ctx-reformule")
            if d.soft("context-revert") {
                d.pause(0.6)
                d.shot("ctx-revenu-a-mon-texte")
            }
        }
        d.dismissKeyboard()
        d.tap("context-generate")
        d.wait(d.el("model-save"), 90, "texte V1")
        d.pause(1)
        d.shot("ctx-texte-v1")
        d.soft("Contexte")
        d.pause(1)
        d.shot("ctx-retour-contexte")
        if d.soft("Modifier") {
            d.pause(0.4)
            d.shot("ctx-modifier-apres-retour")
            d.el("context-input").typeText(" Je veux surtout parler des chiffres.")
            d.soft("Terminer")
            d.pause(0.5)
            d.shot("ctx-modifie")
        }
        d.dismissKeyboard()
        d.soft("context-generate")
        d.wait(d.el("model-save"), 90, "texte régénéré")
        d.pause(1)
        d.shot("ctx-texte-regenere")
        d.tap("model-ask-change")
        d.pause(0.8)
        d.soft("Plus court")
        d.shot("ctx-feuille-modification")
        d.soft("Envoyer")
        _ = d.el("versions").waitForExistence(timeout: 90)
        d.pause(1.5)
        d.shot("ctx-v2")
        d.soft("model-save")
        d.wait(d.el("create-schedule"), 10, "planification")
        d.tap("schedule-save")
        d.acceptSystemAlert(4)
        d.wait(d.el("schedule-start-first"), 15, "entraînement créé")
        d.tap("schedule-start-first")
        d.wait(d.el("practice"), 15, "séance")
        d.pause(1.5)
        d.shot("ctx-seance-texte")
    }

    func test3_Navigation() {
        // Séance → fermer
        d.soft("Fermer")
        d.pause(1.2)
        d.shot("nav-apres-fermer-seance")
        d.goToTabs()
        d.tap("tab-index")
        d.pause(1)
        d.shot("nav-home")
        if d.softContaining("Lancer ma session") {
            d.wait(d.el("practice"), 15, "séance depuis l'accueil")
            d.pause(1)
            // Séance → conversation → fermer : doit revenir à la séance.
            if d.soft("practice-talk") {
                d.pause(3)
                d.shot("nav-conversation")
                d.soft("Fermer")
                d.pause(1.5)
                d.shot("nav-apres-fermer-conversation")
            }
            // Geste de retour depuis la séance.
            d.edgeSwipeBack()
            d.pause(1.2)
            d.shot("nav-apres-geste-retour-seance")
        }
        d.goToTabs()
        d.tap("tab-history")
        d.pause(1)
        d.shot("nav-historique")
        if d.tapFirstRow() {
            d.pause(1.2)
            d.shot("nav-detail")
            if d.softContaining("Reprendre l") {
                d.wait(d.el("practice"), 15, "séance depuis le détail")
                d.pause(1)
                d.soft("Fermer")
                d.pause(1.2)
                d.shot("nav-apres-fermer-seance-depuis-detail")
            }
            // Séance complète depuis le détail : l'enregistrement doit revenir à CE détail,
            // et « Retour » ensuite à l'historique (pas à un second détail).
            if d.softContaining("Reprendre l") {
                d.wait(d.el("practice"), 15, "séance depuis le détail")
                d.pause(1)
                d.tap("practice-record")
                d.pause(3)
                d.tap("practice-record")
                _ = d.el("practice-retake").waitForExistence(timeout: 10)
                d.tap("practice-finish")
                _ = d.el("feeling-3").waitForExistence(timeout: 10)
                d.tap("feeling-3")
                d.tap("practice-save")
                d.pause(1.5)
                d.shot("nav-apres-enregistrement-depuis-detail")
            }
            d.soft("Retour")
            d.pause(1)
            d.shot("nav-apres-retour-detail")
        }
        d.goToTabs()
        d.tap("tab-library")
        d.wait(d.prefixed("library-card-"), 20, "bibliothèque")
        d.prefixed("library-card-").tap()
        d.pause(1.2)
        d.shot("nav-situation")
        // Ouverte d'office pour un débutant : on la replie puis on la rouvre, pour vérifier
        // qu'elle défile au-dessus du pied (lecteur + bouton).
        if d.exists("Masquer la traduction", 2) { d.tap("Masquer la traduction"); d.pause(0.6) }
        if d.soft("Voir la traduction") {
            d.pause(1.2)
            d.shot("nav-situation-traduction")
        }
        d.soft("Bibliothèque")
        d.pause(1)
        d.shot("nav-apres-retour-situation")
        d.goToTabs()
        d.tap("tab-settings")
        d.pause(1)
        d.soft("Confidentialité")
        d.pause(1.2)
        d.shot("nav-confidentialite")
        d.edgeSwipeBack()
        d.pause(1)
        d.shot("nav-apres-retour-confidentialite")
        d.goToTabs()
        d.tap("tab-settings")
        d.app.swipeUp()
        d.pause(0.6)
        if d.soft("Revoir la présentation") {
            d.pause(1.2)
            d.shot("nav-revoir-presentation")
            d.soft("Passer")
            d.pause(1)
            d.soft("onboarding-start")
            d.pause(1.5)
            d.shot("nav-apres-presentation-attendu-reglages")
        }
    }
}
