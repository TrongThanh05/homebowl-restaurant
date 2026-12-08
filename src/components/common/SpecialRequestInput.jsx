import Select from 'react-select';
import { useLanguage } from '../../i18n/languageContext';
import { selectCustomStyles } from '../../utils/reservationConstants';

const SPECIAL_REQUEST_KEYS = [
  'none',
  'window',
  'private',
  'highChair',
  'birthday',
  'wedding',
  'dietary',
  'custom',
];

export function getSpecialRequestLabel(requestKey, customNote, t) {
  if (requestKey === 'custom') {
    const trimmed = customNote.trim();
    return trimmed || t('booking.request.none');
  }
  if (requestKey) {
    return t(`booking.request.${requestKey}`);
  }
  return t('booking.request.none');
}

export default function SpecialRequestInput({
  requestKey,
  customNote,
  onRequestKeyChange,
  onCustomNoteChange,
}) {
  const { t } = useLanguage();

  const options = SPECIAL_REQUEST_KEYS.map((key) => ({
    value: key,
    label: t(`booking.request.${key}`),
  }));

  if (requestKey === 'custom') {
    return (
      <div className="pos-relative sizefull">
        <input
          className="bo-rad-10 sizefull txt10 p-l-20 p-r-40 border-0"
          type="text"
          name="specialRequestNote"
          placeholder={t('booking.specialRequestCustomPlaceholder')}
          value={customNote}
          onChange={(e) => onCustomNoteChange(e.target.value)}
          autoFocus
        />
        <button
          type="button"
          onClick={() => {
            onRequestKeyChange('');
            onCustomNoteChange('');
          }}
          title={t('booking.specialRequestSwitchToSelect')}
          aria-label={t('booking.specialRequestSwitchToSelect')}
          className="ab-r-m m-r-15"
          style={{
            background: 'none',
            border: 'none',
            color: '#666666',
            cursor: 'pointer',
            padding: 0,
            lineHeight: 1,
          }}
        >
          <i className="fa fa-times" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const selectedOption = options.find((opt) => opt.value === requestKey) || null;

  return (
    <Select
      value={selectedOption}
      onChange={(option) => {
        const nextKey = option ? option.value : '';
        onRequestKeyChange(nextKey);
        if (nextKey !== 'custom') {
          onCustomNoteChange('');
        }
      }}
      options={options}
      placeholder={t('booking.specialRequestPlaceholder')}
      styles={selectCustomStyles}
      isClearable
      isSearchable={false}
    />
  );
}
