import { render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { Observable, Subject, of, throwError } from 'rxjs';
import { StudentLookupResult, StudentLookupService, StudentOption } from '../../data-access/student-lookup.service';
import { StudentPickerComponent } from './student-picker.component';

function makeStudents(count: number): StudentOption[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `id-${i + 1}`,
    name: `Student ${String(i + 1).padStart(3, '0')}`,
  }));
}

function result(options: StudentOption[], total = options.length): StudentLookupResult {
  return { options, total, truncated: total > options.length };
}

async function setup(
  search: (term: string) => Observable<StudentLookupResult>,
  inputs: { prefilled?: StudentOption | null } = {},
) {
  const searchSpy = vi.fn(search);
  const studentSelected = vi.fn();
  const view = await render(StudentPickerComponent, {
    providers: [{ provide: StudentLookupService, useValue: { search: searchSpy } }],
    componentInputs: { prefilled: inputs.prefilled ?? null },
    on: { studentSelected },
  });
  return { ...view, searchSpy, studentSelected, user: userEvent.setup() };
}

describe('StudentPickerComponent', () => {
  it('lists the students returned by the search when the field gets focus', async () => {
    const { user } = await setup(() => of(result(makeStudents(3))));
    await user.click(screen.getByRole('combobox'));

    expect(await screen.findByRole('option', { name: 'Student 001' })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });

  it('searches only after the user stops typing for 250 ms', async () => {
    const { user, searchSpy } = await setup(() => of(result([])));
    await waitFor(() => expect(searchSpy).toHaveBeenCalledTimes(1));

    await user.type(screen.getByRole('combobox'), 'mar');
    expect(searchSpy).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(searchSpy).toHaveBeenCalledTimes(2));
    expect(searchSpy).toHaveBeenLastCalledWith('mar');
  });

  it('selects a student with the mouse and emits it', async () => {
    const { user, studentSelected } = await setup(() => of(result(makeStudents(3))));
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Student 002' }));

    expect(studentSelected).toHaveBeenCalledWith(expect.objectContaining({ id: 'id-2', name: 'Student 002' }));
    expect(screen.getByRole('combobox')).toHaveValue('Student 002');
  });

  it('selects a student with the arrow keys and Enter', async () => {
    const { user, studentSelected } = await setup(() => of(result(makeStudents(3))));
    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('option', { name: 'Student 001' });

    await user.keyboard('{ArrowDown}{ArrowDown}');
    const active = screen.getAllByRole('option')[1];
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-activedescendant', active.id);

    await user.keyboard('{Enter}');
    expect(studentSelected).toHaveBeenCalledWith({ id: 'id-2', name: 'Student 002' });
  });

  it('wraps around with ArrowUp from the first option', async () => {
    const { user, studentSelected } = await setup(() => of(result(makeStudents(3))));
    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('option', { name: 'Student 001' });

    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}');
    expect(studentSelected).toHaveBeenCalledWith({ id: 'id-3', name: 'Student 003' });
  });

  it('closes the list with Escape without selecting anyone', async () => {
    const { user, studentSelected } = await setup(() => of(result(makeStudents(2))));
    const input = screen.getByRole('combobox');
    await user.click(input);
    await screen.findByRole('option', { name: 'Student 001' });
    expect(input).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(studentSelected).not.toHaveBeenCalled();
  });

  it('shows a no results message when nobody matches', async () => {
    const { user } = await setup(() => of(result([])));
    await user.type(screen.getByRole('combobox'), 'zzz');

    expect(await screen.findByTestId('payments-student-no-results')).toHaveTextContent('Sin resultados');
  });

  it('shows an error message when the search fails', async () => {
    const { user } = await setup(() => throwError(() => new Error('boom')));
    await user.click(screen.getByRole('combobox'));

    expect(await screen.findByTestId('payments-student-no-results')).toHaveTextContent(
      'No se pudieron cargar los alumnos.',
    );
  });

  it('warns that there are more students than the ones listed', async () => {
    const { user } = await setup(() => of(result(makeStudents(100), 250)));
    await user.click(screen.getByRole('combobox'));

    expect(await screen.findByTestId('payments-student-truncated')).toBeInTheDocument();
  });

  it('does not show the truncation warning when every match is listed', async () => {
    const { user } = await setup(() => of(result(makeStudents(5))));
    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('option', { name: 'Student 001' });

    expect(screen.queryByTestId('payments-student-truncated')).not.toBeInTheDocument();
  });

  it('announces the number of available students in the status region', async () => {
    const { user } = await setup(() => of(result(makeStudents(4))));
    await user.click(screen.getByRole('combobox'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('4 alumnos disponibles.'));
  });

  it('announces that it is searching while the request is pending', async () => {
    const pending = new Subject<StudentLookupResult>();
    const { user } = await setup(() => pending.asObservable());
    await user.click(screen.getByRole('combobox'));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Buscando alumnos'));
  });

  it('selects the prefilled student on start and keeps it listed even if the search lacks it', async () => {
    const prefilled = { id: 'id-999', name: 'Prefilled Person' };
    const { user, studentSelected } = await setup(() => of(result(makeStudents(2))), { prefilled });

    expect(studentSelected).toHaveBeenCalledWith(prefilled);
    expect(screen.getByRole('combobox')).toHaveValue('Prefilled Person');

    await user.clear(screen.getByRole('combobox'));
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: 'Prefilled Person' })).toBeInTheDocument();
  });

  it('emits null when the user edits the text after choosing a student', async () => {
    const { user, studentSelected } = await setup(() => of(result(makeStudents(2))));
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Student 001' }));
    studentSelected.mockClear();

    await user.type(screen.getByRole('combobox'), 'x');
    expect(studentSelected).toHaveBeenCalledWith(null);
  });

  it('finds and selects the 60th student by typing part of the name', async () => {
    const all = makeStudents(120);
    const { user, studentSelected, searchSpy } = await setup(term =>
      of(
        term
          ? result(all.filter(s => s.name.toLowerCase().includes(term.toLowerCase())))
          : result(all.slice(0, 100), all.length),
      ),
    );

    await user.type(screen.getByRole('combobox'), 'Student 060');
    await user.click(await screen.findByRole('option', { name: 'Student 060' }));

    await waitFor(() => expect(searchSpy).toHaveBeenCalledWith('Student 060'));
    expect(studentSelected).toHaveBeenCalledWith(expect.objectContaining({ id: 'id-60', name: 'Student 060' }));
  });

  it('scrolls the active option into view with the arrow keys, also when wrapping to the last one', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { user } = await setup(() => of(result(makeStudents(3))));
    await user.click(screen.getByRole('combobox'));
    await screen.findByRole('option', { name: 'Student 001' });

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' }));
    scrollIntoView.mockClear();

    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' }));
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[2].id);
  });
});
