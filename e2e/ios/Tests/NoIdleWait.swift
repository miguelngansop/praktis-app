import XCTest
import ObjectiveC

/// Praktis anime son fond en continu (l'aurore « respire ») : l'app n'est jamais
/// au repos et XCUITest attendrait indéfiniment avant chaque action. On neutralise
/// l'attente de quiescence (API privée d'XCTest, comme le font les outils de test
/// pour React Native) ; les tests attendent eux-mêmes les éléments avec waitForExistence.
enum NoIdleWait {
    private static var done = false

    static func install() {
        guard !done, let cls = NSClassFromString("XCUIApplicationProcess") else { return }
        done = true
        let noop1: @convention(block) (AnyObject, Bool) -> Void = { _, _ in }
        let noop2: @convention(block) (AnyObject, Bool, Bool) -> Void = { _, _, _ in }
        replace(cls, "waitForQuiescenceIncludingAnimationsIdle:", imp_implementationWithBlock(noop1))
        replace(cls, "waitForQuiescenceIncludingAnimationsIdle:isPreEvent:", imp_implementationWithBlock(noop2))
    }

    private static func replace(_ cls: AnyClass, _ name: String, _ imp: IMP) {
        guard let m = class_getInstanceMethod(cls, NSSelectorFromString(name)) else { return }
        method_setImplementation(m, imp)
    }
}
