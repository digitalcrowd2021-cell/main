const MEMBER_PORTAL_URL = "https://unitycredit.in/member/login";

function App() {
  window.location.replace(MEMBER_PORTAL_URL);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div style={{ textAlign: "center" }}>
        <h2>Unity Credit</h2>
        <p>Opening Member Portal...</p>
      </div>
    </div>
  );
}

export default App;