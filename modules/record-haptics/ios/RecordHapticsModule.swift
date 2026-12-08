import CoreHaptics
import ExpoModulesCore
import UIKit

public final class RecordHapticsModule: Module {
  private var engine: CHHapticEngine?

  public func definition() -> ModuleDefinition {
    Name("OneDayOneRecordHaptics")

    AsyncFunction("prepare") {
      _ = try self.startedEngine()
    }.runOnQueue(.main)

    AsyncFunction("pulse") { (strength: Double, _: Int) in
      guard UIApplication.shared.applicationState == .active else { return }
      guard let engine = try self.startedEngine() else { return }
      let intensity = CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(min(max(strength, 0), 1)))
      let sharpness = CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.58)
      let event = CHHapticEvent(eventType: .hapticTransient, parameters: [intensity, sharpness], relativeTime: 0)
      let pattern = try CHHapticPattern(events: [event], parameters: [])
      try engine.makePlayer(with: pattern).start(atTime: 0)
    }.runOnQueue(.main)
  }

  private func startedEngine() throws -> CHHapticEngine? {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return nil }
    if engine == nil {
      let newEngine = try CHHapticEngine()
      newEngine.playsHapticsOnly = true
      newEngine.isAutoShutdownEnabled = true
      engine = newEngine
    }
    do {
      try engine?.start()
      return engine
    } catch {
      engine = nil
      throw error
    }
  }
}
