// Soft brief nudge (Nic, 2026-11-24 — replaces the 2026-08-18 hard block):
// a save that ADDS a designer while the brief is empty asks "save anyway?".
// It can always be bypassed — the designer may have been briefed in person.
// Later saves of the same job do not ask again, so a job briefed face to
// face is not nagged on every edit.
export function briefNudgeNeeded(input: {
  selectedDesignerIds: string[]
  savedDesignerIds:    string[]
  briefText:           string
}): boolean {
  if (input.briefText.trim().length > 0) return false
  return input.selectedDesignerIds.some(id => !input.savedDesignerIds.includes(id))
}

// A Draft may not move on until someone picked a designer or tapped None
// (Nic, 2026-12-04: "a required choice since its for clarity"). Checked by
// both job forms and by /stage and /submit when a job leaves Drafts.
export function designerChoiceMade(designerCount: number, noDesigner: boolean): boolean {
  return designerCount > 0 || noDesigner
}
