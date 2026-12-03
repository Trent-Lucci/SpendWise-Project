import { CSVUploader } from '../components/CSVUploader';

export const ImportPage = ({ onUploadSuccess, onClearAll, onExportCSV }) => {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Statement Operations</h2>
      <CSVUploader 
        onUploadSuccess={onUploadSuccess}
        onClearAll={onClearAll}
        onExportCSV={onExportCSV}
      />
    </div>
  );
};