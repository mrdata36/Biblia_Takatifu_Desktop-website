import { useCallback, useEffect, useState } from 'react';
import { SiteFooter } from './components/SiteFooter';
import { SiteHeader } from './components/SiteHeader';
import { useFirebase } from './context/FirebaseContext';
import { AdminPage } from './pages/AdminPage';
import { BuyPage } from './pages/BuyPage';
import { HomePage } from './pages/HomePage';
import { OrderStatusPage } from './pages/OrderStatusPage';

interface RouteState {
  pathname: string;
  search: string;
}

function getCurrentRoute(): RouteState {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export default function App() {
  const { recordVisitOnMount } = useFirebase();
  const [route, setRoute] = useState<RouteState>(getCurrentRoute);

  useEffect(() => {
    void recordVisitOnMount();
  }, [recordVisitOnMount]);

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setRoute({ pathname: url.pathname, search: url.search });
    if (!url.hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  const { pathname, search } = route;
  const orderMatch = pathname.match(/^\/order\/([^/]+)\/?$/);

  let content = <HomePage onNavigate={navigate} />;
  if (pathname === '/buy' || pathname === '/buy/') {
    content = <BuyPage queryString={search} onNavigate={navigate} />;
  } else if (orderMatch) {
    content = (
      <OrderStatusPage
        orderCode={decodeURIComponent(orderMatch[1])}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/order' || pathname === '/order/') {
    content = <OrderStatusPage onNavigate={navigate} />;
  } else if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    content = <AdminPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F7] text-[#111827]">
      <SiteHeader currentPath={pathname} onNavigate={navigate} />
      <div className="flex-1">{content}</div>
      {!pathname.startsWith('/admin') && <SiteFooter onNavigate={navigate} />}
    </div>
  );
}
