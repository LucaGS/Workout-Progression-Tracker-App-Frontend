import { useEffect, useRef } from 'react';
import { onRemoteChange } from './changes';

// Calls `reload` whenever a background sync brought new data from the server.
export const useRemoteChanges = (reload) => {
  const ref = useRef(reload);
  ref.current = reload;
  useEffect(() => onRemoteChange(() => ref.current && ref.current()), []);
};
