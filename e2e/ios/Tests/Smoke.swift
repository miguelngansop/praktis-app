import XCTest

final class Smoke: XCTestCase {
    override func setUp() { NoIdleWait.install() }

    func testDumpHierarchy() {
        let app = XCUIApplication(bundleIdentifier: "com.softlydesign.praktis")
        app.activate()
        sleep(2)
        print("=== HIERARCHY ===")
        print(app.debugDescription)
        print("=== END ===")
    }
}
