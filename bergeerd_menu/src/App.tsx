import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NotFound from "@/components/NotFound";
import { useMenu } from "@/core/menu";
import EmberTheme from "@/themes/ember";

const queryClient = new QueryClient();

/** One page; /ardabil is an old address of it that may still be in use. */
const isHome = /^\/(index\.html|ardabil\/?)?$/i.test(window.location.pathname);

const App = () => (
  <QueryClientProvider client={queryClient}>{isHome ? <Home /> : <NotFound />}</QueryClientProvider>
);

const Home = () => <EmberTheme menu={useMenu()} />;

export default App;
