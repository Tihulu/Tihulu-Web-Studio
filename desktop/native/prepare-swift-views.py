"""Split two expressions in the pinned Swift editor for deterministic release builds."""
from pathlib import Path
import sys
import textwrap

source = Path(sys.argv[1]) / 'Sources' / 'NoSpeakerStudio'
daw = source / 'DAWSetupAssistantView.swift'
text = daw.read_text()
old = r'''        return ([daw.rawValue] + (groupPort.map { [$0.name] } ?? []) + [statusText] + (displayedPort.map { [$0] } ?? []) + rows + instructions).joined(separator:"\n")'''
new = r'''        var lines: [String] = [daw.rawValue]
        if let groupPort { lines.append(groupPort.name) }
        lines.append(statusText)
        if let displayedPort { lines.append(displayedPort) }
        lines.append(contentsOf: rows)
        lines.append(contentsOf: instructions)
        return lines.joined(separator: "\n")'''
if text.count(old) != 1:
    raise ValueError('Review the pinned DAW report expression.')
daw.write_text(text.replace(old, new))
builder = source / 'InstrumentBuilderView.swift'
text = builder.read_text()
begin = text.index('    private var sessionPanel: some View {')
end = text.index('    private var sessionSoundSummary:', begin)
panel = text[begin:end]
groups = [
    ('desktopSessionOverview', 'Text(setupDevice == .lidar'),
    ('desktopControllerBindings', 'DisclosureGroup("Input details'),
    ('desktopSessionOutput', 'gamepadOutputPanel'),
    ('desktopCameraSetup', 'if physical && syntheticSource != .camera'),
    ('desktopRemoteSetup', 'if physical && draft.routes.contains(where: { $0.source == .phone || $0.source == .tablet })'),
    ('desktopSessionTransport', 'let cameraPreset ='),
    ('desktopPerformanceControls', 'EnsembleTakePanel()'),
    ('desktopRibbonControls', 'if studio.patchRunning && studio.patchNativeBar'),
    ('desktopSessionDiagnostics', 'if physical && draft.routes.contains(where: { $0.source == .camera })')
]
starts = [panel.index('                '+marker) for _, marker in groups]
starts.append(panel.rindex('            }.padding(8)'))
if starts != sorted(set(starts)):
    raise ValueError('Review pinned session sections before splitting.')
properties = []
for i, (name, _) in enumerate(groups):
    body = textwrap.indent(textwrap.dedent(panel[starts[i]:starts[i + 1]]), '        ')
    properties.append('    @ViewBuilder private var '+name+': some View {\n'+body+'    }\n\n')
references = ''.join('                '+name+'\n' for name,_ in groups)
builder.write_text(text[:begin]+panel[:starts[0]]+references+panel[starts[-1]:]+''.join(properties)+text[end:])
