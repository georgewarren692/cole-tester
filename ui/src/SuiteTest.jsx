// Tests that run in the older test page (controllers, wheels, keyboards, mice, sound), shown inside the app until
// each one is rebuilt here.
export default function SuiteTest({ test }) {
  return (
    <iframe className="suite" title={test.name} src={`/suite.html?embed&cat=${test.id}`}
      allow="gamepad; microphone; clipboard-write; autoplay" />
  )
}
