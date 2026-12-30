import XCTest

/// Petites aides pour piloter Praktis par identifiant (testID) ou par libellé
/// d'accessibilité, sans dépendre de coordonnées.
final class Driver {
    let app = XCUIApplication(bundleIdentifier: "com.softlydesign.praktis")
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    /// Compte de l'instance Clerk de développement, donné par `E2E_EMAIL` / `E2E_CODE` (voir run.sh).
    static let testEmail = ProcessInfo.processInfo.environment["E2E_EMAIL"] ?? "e2e@example.com"
    static let testCode = ProcessInfo.processInfo.environment["E2E_CODE"] ?? "000000"
    private let shots: String
    private var step = 0

    init() {
        let env = ProcessInfo.processInfo.environment
        shots = env["SHOTS"] ?? NSTemporaryDirectory()
        try? FileManager.default.createDirectory(atPath: shots, withIntermediateDirectories: true)
    }

    /// Élément dont l'identifiant ou le libellé vaut exactement `key`.
    func el(_ key: String) -> XCUIElement {
        let p = NSPredicate(format: "identifier == %@ OR label == %@", key, key)
        return app.descendants(matching: .any).matching(p).firstMatch
    }

    /// Élément dont le libellé contient `text`.
    func containing(_ text: String) -> XCUIElement {
        let p = NSPredicate(format: "label CONTAINS[c] %@", text)
        return app.descendants(matching: .any).matching(p).firstMatch
    }

    @discardableResult
    func wait(_ e: XCUIElement, _ timeout: TimeInterval = 15, _ what: String, file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        if !e.waitForExistence(timeout: timeout) {
            dump("ECHEC-\(what)")
            XCTFail("introuvable après \(Int(timeout)) s : \(what)", file: file, line: line)
        }
        return e
    }

    func tap(_ key: String, timeout: TimeInterval = 15, file: StaticString = #filePath, line: UInt = #line) {
        let e = wait(el(key), timeout, key, file: file, line: line)
        e.tap()
    }

    func tapContaining(_ text: String, timeout: TimeInterval = 15, file: StaticString = #filePath, line: UInt = #line) {
        let e = wait(containing(text), timeout, text, file: file, line: line)
        e.tap()
    }

    func type(_ key: String, _ text: String, file: StaticString = #filePath, line: UInt = #line) {
        let e = wait(el(key), 15, key, file: file, line: line)
        e.tap()
        e.typeText(text)
    }

    func exists(_ key: String, _ timeout: TimeInterval = 2) -> Bool {
        el(key).waitForExistence(timeout: timeout)
    }

    /// Accepte une alerte système (micro, notifications, dictée) si elle est affichée.
    func acceptSystemAlert(_ timeout: TimeInterval = 3) {
        for label in ["Autoriser", "Allow", "OK", "Autoriser une fois"] {
            let b = springboard.buttons[label]
            if b.waitForExistence(timeout: timeout) { b.tap(); return }
        }
    }

    func pause(_ s: Double) { Thread.sleep(forTimeInterval: s) }

    /// Capture d'écran numérotée, écrite dans $SHOTS.
    func shot(_ name: String) {
        step += 1
        let png = XCUIScreen.main.screenshot().pngRepresentation
        let path = "\(shots)/\(String(format: "%02d", step))-\(name).png"
        FileManager.default.createFile(atPath: path, contents: png)
    }

    /// Arbre d'accessibilité de l'écran courant, pour diagnostiquer un échec.
    func dump(_ name: String) {
        shot(name)
        let path = "\(shots)/\(String(format: "%02d", step))-\(name).txt"
        FileManager.default.createFile(atPath: path, contents: app.debugDescription.data(using: .utf8))
    }

    /// Premier élément dont l'identifiant commence par `prefix`.
    func prefixed(_ prefix: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH %@", prefix)).firstMatch
    }

    func dismissKeyboard() {
        guard app.keyboards.count > 0 else { return }
        let done = app.keyboards.buttons.matching(NSPredicate(format: "label IN %@", ["OK", "Terminé", "Done"])).firstMatch
        if done.exists { done.tap(); return }
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap()
    }

    /// Revient aux onglets : remonte la pile tant que la barre d'onglets n'est pas visible.
    func goToTabs() {
        for _ in 0..<5 {
            if el("tab-create").waitForExistence(timeout: 1.5) && el("tab-create").isHittable { return }
            let back = app.buttons.matching(NSPredicate(format: "label BEGINSWITH '‹' OR label IN %@", ["Retour", "Fermer", "Historique", "Annuler", "Bibliothèque", "Contexte", "Texte"])).firstMatch
            if back.exists { back.tap() } else { app.swipeRight() }
            pause(0.8)
        }
        dump("ECHEC-retour-onglets")
        XCTFail("barre d'onglets introuvable")
    }

    /// Bouton d'une alerte affichée par l'app (Alert.alert).
    func acceptAppAlert(_ labels: [String], _ timeout: TimeInterval = 5) {
        let alert = app.alerts.firstMatch
        guard alert.waitForExistence(timeout: timeout) else { return }
        for l in labels where alert.buttons[l].exists { alert.buttons[l].tap(); return }
        alert.buttons.element(boundBy: alert.buttons.count - 1).tap()
    }

    /// Toucher tolérant : consigne l'absence au lieu d'échouer. Renvoie `true` si touché.
    @discardableResult
    func soft(_ key: String, _ timeout: TimeInterval = 6) -> Bool {
        let e = el(key)
        guard e.waitForExistence(timeout: timeout) else { dump("ABSENT-\(key)"); return false }
        e.tap()
        return true
    }

    @discardableResult
    func softContaining(_ text: String, _ timeout: TimeInterval = 6) -> Bool {
        let e = containing(text)
        guard e.waitForExistence(timeout: timeout) else { dump("ABSENT-\(text)"); return false }
        e.tap()
        return true
    }

    /// Geste de retour iOS : glissement depuis le bord gauche.
    func edgeSwipeBack() {
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.5))
        let end = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5))
        start.press(forDuration: 0.05, thenDragTo: end)
    }

    /// Première ligne cliquable de la liste de l'historique (entraînements).
    func tapFirstRow() -> Bool {
        let p = NSPredicate(format: "label CONTAINS[c] %@ OR label CONTAINS[c] %@", "session", "Quotidien")
        let row = app.buttons.matching(p).firstMatch
        guard row.waitForExistence(timeout: 5) else { dump("ABSENT-ligne-historique"); return false }
        row.tap()
        return true
    }
}
