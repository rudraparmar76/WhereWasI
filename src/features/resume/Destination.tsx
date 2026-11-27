export function Destination({ value, set }: { value: string; set: (value: string) => void }) {
  return (
    <select aria-label="Resume destination" value={value} onChange={(e) => set(e.target.value)}>
      <option value="new">New window · auto-save</option>
      <option value="current">Current window · manual</option>
    </select>
  )
}
