import CardContainer from "./components/CardContainer";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";

function App() {
  return (
    <div className="flex flex-col h-screen w-screen">
      <Topbar />
      <div className="flex flex-1 items-start justify-between">
        <CardContainer />
        <Sidebar />
      </div>
    </div>
  );
}

export default App;
