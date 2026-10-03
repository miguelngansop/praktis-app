import XCTest

/// Parcours complet d'un nouvel utilisateur. Les étapes s'enchaînent dans l'ordre
/// alphabétique des méthodes ; reset.sh doit avoir été lancé avant test01.
final class Journey: XCTestCase {
    static let d = Driver()
    var d: Driver { Self.d }

    override func setUp() {
        NoIdleWait.install()
        continueAfterFailure = false
        d.app.activate()
    }

    func test01_Onboarding() {
        d.wait(d.el("onboarding"), 90, "écran d'accueil (bundle Metro chargé)")
        d.shot("accueil-1")
        for i in 2...4 {
            d.tap("Continuer")
            d.pause(0.8)
            d.shot("accueil-\(i)")
        }
        d.tapContaining("Intermédiaire")
        d.shot("accueil-niveau")
        // Dernière page : consentement IA puis « Commencer » (ou « J'accepte et je commence »).
        if d.exists("onboarding-start", 1) { d.app.swipeUp(); d.pause(0.5); d.shot("accueil-consentement"); d.tap("onboarding-start") }
        else { d.tap("Commencer") }
    }

    func test02_SignIn() {
        d.wait(d.el("sign-in"), 20, "écran de connexion")
        d.shot("connexion")
        d.type("sign-in-email", "e2e+clerk_test@example.com")
        d.tap("sign-in-send")
        d.wait(d.el("sign-in-code"), 20, "champ du code")
        d.shot("connexion-code")
        d.type("sign-in-code", "000000")
        d.wait(d.el("home"), 30, "accueil connecté")
        d.pause(1.5)
        d.shot("home")
    }

    func test03_CreateExercise() {
        d.tap("tab-create")
        d.wait(d.el("create-context"), 10, "écran du contexte")
        d.shot("contexte")
        d.tap("context-type")
        d.type("context-input", "Demain j'ai un entretien pour un poste de développeur mobile. "
            + "Je veux présenter mon parcours en deux phrases et dire pourquoi j'aime le travail en équipe.")
        d.shot("contexte-saisi")
        d.dismissKeyboard()
        d.tap("context-generate")
        d.wait(d.el("create-model"), 10, "écran du texte")
        d.wait(d.el("model-save"), 90, "texte écrit par l'IA")
        d.pause(1)
        d.shot("texte-ia")
        d.tap("model-save")
        d.wait(d.el("create-schedule"), 10, "écran de planification")
        d.shot("planification")
        d.tap("schedule-save")
        d.acceptSystemAlert(5)
        d.wait(d.el("schedule-start-first"), 15, "feuille « Entraînement créé »")
        d.pause(0.6)
        d.shot("entrainement-cree")
        d.tap("schedule-start-first")
    }

    func test04_Practice() {
        d.wait(d.el("practice"), 15, "studio de voix")
        d.pause(1)
        d.shot("studio")
        d.tap("practice-listen")
        // La synthèse peut prendre plusieurs secondes (jusqu'à 9 s observées) : on attend que la
        // lecture démarre vraiment, puis on laisse avancer le surlignage des mots.
        d.wait(d.el("Mettre la voix en pause"), 30, "lecture du modèle")
        d.pause(3)
        d.shot("studio-ecoute")
        d.pause(2)
        d.shot("studio-ecoute-suite")
        d.tap("practice-listen")
        _ = d.el("Écouter ton texte").waitForExistence(timeout: 5)
        d.tap("practice-record")
        d.acceptSystemAlert(3)
        d.pause(4)
        d.shot("studio-enregistrement")
        d.tap("practice-record")
        d.wait(d.el("practice-retake"), 10, "relecture de la prise")
        d.shot("studio-prise")
        d.tap("practice-finish")
        d.wait(d.el("feeling-4"), 10, "feuille du ressenti")
        d.tap("feeling-4")
        d.shot("ressenti")
        d.tap("practice-save")
        d.wait(d.el("exercise-detail"), 15, "détail de l'entraînement")
        d.pause(1)
        d.shot("detail")
    }

    func test05_Library() {
        d.goToTabs()
        d.tap("tab-library")
        d.wait(d.el("library"), 10, "bibliothèque")
        d.wait(d.prefixed("library-card-"), 20, "situations chargées")
        d.pause(1)
        d.shot("bibliotheque")
        d.prefixed("library-card-").tap()
        d.wait(d.el("library-item"), 10, "fiche de situation")
        d.pause(1)
        d.shot("situation")
        if d.exists("library-translation") { d.tap("library-translation"); d.pause(0.6); d.shot("situation-traduction") }
        if d.exists("library-add") {
            d.tap("library-add")
            d.wait(d.el("create-schedule"), 15, "planification depuis la bibliothèque")
            d.pause(0.6)
            d.shot("situation-planification")
            d.tap("schedule-save")
            d.acceptSystemAlert(3)
            d.wait(d.el("schedule-later"), 15, "feuille « Entraînement créé »")
            d.tap("schedule-later")
            d.pause(1.2)
            d.shot("situation-ajoutee")
        }
    }

    func test06_History() {
        d.goToTabs()
        d.tap("tab-history")
        d.wait(d.el("history"), 10, "historique")
        d.pause(1)
        d.shot("historique")
    }

    func test07_Settings() {
        d.goToTabs()
        d.tap("tab-settings")
        d.wait(d.el("settings"), 10, "réglages")
        d.pause(1)
        d.shot("reglages")
        for _ in 0..<3 { d.app.swipeUp() }
        d.pause(1)
        d.shot("reglages-bas")
        // Le bas de la liste doit rester au-dessus de la barre d'onglets flottante.
        let signOut = d.el("sign-out").frame, tabTop = d.el("tab-index").frame.minY
        XCTAssertLessThanOrEqual(signOut.maxY, tabTop + 1, "« Se déconnecter » masqué par la barre d'onglets")
        d.app.swipeDown(); d.app.swipeDown()
    }

    func test08_Talk() {
        d.goToTabs()
        d.tap("tab-index")
        d.wait(d.el("home"), 10, "accueil")
        d.shot("home-apres")
        d.tapContaining("Lancer ma session")
        d.wait(d.el("practice-talk"), 15, "bouton Discuter en direct")
        d.tap("practice-talk")
        d.wait(d.el("talk"), 10, "conversation")
        d.acceptSystemAlert(3)
        d.pause(12)
        d.shot("conversation")
        if d.el("talk-end").isEnabled { d.tap("talk-end") }
        d.wait(d.el("talk-back"), 90, "fin de conversation")
        d.pause(1)
        d.shot("conversation-fin")
        d.tap("talk-back")
    }

    func test09_SignOut() {
        d.goToTabs()
        d.tap("tab-settings")
        d.wait(d.el("sign-out"), 10, "bouton de déconnexion")
        d.el("sign-out").tap()
        d.pause(1)
        d.shot("deconnexion-confirmation")
        d.acceptAppAlert(["Se déconnecter", "Déconnexion", "OK"])
        d.wait(d.el("sign-in"), 15, "retour à la connexion")
        d.shot("deconnecte")
    }
}
