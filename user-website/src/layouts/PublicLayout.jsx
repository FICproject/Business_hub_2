import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
export const PublicLayout = () => {
    return (<div className="min-h-dvh flex flex-col bg-navy-950 text-slate-800">
      <Navbar />
      <main className="flex-grow bg-slate-50">
        <Outlet />
      </main>
      <Footer />
    </div>);
};
