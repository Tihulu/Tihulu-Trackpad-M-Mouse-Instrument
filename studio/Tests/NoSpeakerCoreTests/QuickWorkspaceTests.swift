import Testing
@testable import NoSpeakerCore

@Test func quickWorkspaceExpressionRolesDoNotShareTouchPressureCC11() {
    for plan in QuickWorkspace.allCases {
        #expect(plan.touchPressureExpression == !plan.usesExpressionHelper)
        if plan.usesExpressionHelper {
            #expect(plan.usesDAW)
            #expect(plan.helperUsesMouse != plan.instrumentUsesMouse)
            #expect(plan.nextStep.contains("CC11"))
        }
    }
    #expect(QuickWorkspace.hybrid.helperUsesMouse)
    #expect(QuickWorkspace.reverse.instrumentUsesMouse)
    #expect(!QuickWorkspace.solo.usesDAW)
    #expect(QuickWorkspace.drums.usesDrums)
    #expect(!QuickWorkspace.drums.usesDAW)
    #expect(QuickWorkspace.logic.usesDAW && !QuickWorkspace.logic.usesExpressionHelper)
}
