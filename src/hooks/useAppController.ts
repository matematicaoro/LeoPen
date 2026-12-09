import { useAppState } from './app/useAppState';
import { useViewerSetup } from './app/useViewerSetup';
import { useDocumentPersistence } from './app/useDocumentPersistence';
import { useAnnotationEditing } from './app/useAnnotationEditing';
import { useDocumentManagement } from './app/useDocumentManagement';
import { useInsertContent } from './app/useInsertContent';
import { useProjectionAndExport } from './app/useProjectionAndExport';
import { useViewportNavigation } from './app/useViewportNavigation';
import { useDocumentSearch } from './app/useDocumentSearch';
import { useWorkspaceDerived } from './app/useWorkspaceDerived';
import { useToolShortcuts } from './app/useToolShortcuts';

/**
 * Compone gli hook di Leo Pen, nello stesso ordine in cui il codice era scritto in origine
 * (l'ordine delle chiamate è quello che conta per React). L'interfaccia (components/app/*)
 * legge da qui ciò che le serve.
 */
export function useAppController() {
  const appState = useAppState();
  const viewerSetup = useViewerSetup({ ...appState });
  const documentPersistence = useDocumentPersistence({ ...appState });
  const annotationEditing = useAnnotationEditing({ ...appState });
  const documentManagement = useDocumentManagement({ ...appState, ...viewerSetup, ...documentPersistence });
  const insertContent = useInsertContent({ ...appState, ...annotationEditing });
  const projectionAndExport = useProjectionAndExport({ ...appState });
  const viewportNavigation = useViewportNavigation({ ...appState });
  const documentSearch = useDocumentSearch({ ...appState, ...viewportNavigation });
  const workspaceDerived = useWorkspaceDerived({ ...appState, ...annotationEditing });
  useToolShortcuts(appState);

  return {
    ...appState,
    ...viewerSetup,
    ...documentPersistence,
    ...annotationEditing,
    ...documentManagement,
    ...insertContent,
    ...projectionAndExport,
    ...viewportNavigation,
    ...documentSearch,
    ...workspaceDerived,
  };
}

export type AppController = ReturnType<typeof useAppController>;
