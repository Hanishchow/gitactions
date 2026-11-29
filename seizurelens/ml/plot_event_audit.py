"""Plot patient-level exploratory event-audit rates; no raw EEG required."""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

root = Path(__file__).resolve().parents[1]
data = json.loads((root / 'reports/eeg_event_audit_dev19.json').read_text())
rows = data['results']['0']['per_patient']
def rate(row, period):
    counts = row[period]
    return 100 * counts['present'] / sum(counts.values())

rows.sort(key=lambda row: rate(row, 'interictal'))
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 10,
                     'axes.spines.top': False, 'axes.spines.right': False})
fig, ax = plt.subplots(figsize=(12, 9), facecolor='#f6f4ef')
ax.set_facecolor('#f6f4ef')
for y, row in enumerate(rows):
    control, event = rate(row, 'interictal'), rate(row, 'postictal')
    ax.plot([control, event], [y, y], color='#b8bfbc', linewidth=1, zorder=1)
    ax.scatter(control, y, color='#637d83', s=35, zorder=2)
    ax.scatter(event, y, color='#bc7047', s=35, zorder=3)
ax.scatter([], [], color='#637d83', label='Interictal spans')
ax.scatter([], [], color='#bc7047', label='Post-seizure spans')
ax.set_yticks(range(len(rows)), [r['patient'].upper() for r in rows])
ax.set_xlim(-3, 103)
ax.set_xticks([0, 25, 50, 75, 100])
ax.grid(axis='x', color='#d8ddda', linewidth=.7)
ax.set_xlabel('Spans marked “present” by the exploratory rule (%)')
ax.legend(loc='lower right', frameon=False, ncol=2)
fig.text(.08, .96, 'EEG event audit | variation between patients', fontsize=19, weight='bold', color='#172334')
fig.text(.08, .923, '19 development patients · leave-one-patient-out refits · zero-delay, 2-minute spans', fontsize=10, color='#9d4e39')
fig.text(.08, .065, 'Exploratory epilepsy EEG only. Repeated interictal spans are not independent people; no PNES events were tested.', fontsize=9, color='#4a555a')
fig.text(.08, .035, 'Post-seizure rates use 2–10 spans per patient. These refitted models differ from the model shipped in the app.', fontsize=9, color='#4a555a')
fig.subplots_adjust(left=.12, right=.96, top=.88, bottom=.14)
for name in ('eeg-exploratory-results.png', 'eeg-validation.png'):
    fig.savefig(root / 'reports' / name, dpi=180, facecolor=fig.get_facecolor())
print('Wrote exploratory figures to', root / 'reports')
