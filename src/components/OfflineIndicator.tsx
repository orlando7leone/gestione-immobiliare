/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xl shadow-amber-500/15 dark:shadow-amber-900/30 border border-amber-400/40 animate-pulse">
      <WifiOff className="w-4 h-4" />
      <span>Modalità Offline — I dati e i calcoli sono salvati localmente.</span>
    </div>
  );
};
