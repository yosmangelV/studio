import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { BoxingGymAPIService } from '../../../core/api/students.service';
import { STUDENT_LOOKUP_LIMIT, StudentLookupService } from './student-lookup.service';

const row = (i: number, isActive = true) => ({ id: `id-${i}`, full_name: `Student ${i}`, is_active: isActive });

describe('StudentLookupService', () => {
  const api = { listStudentsStudentsGet: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [{ provide: BoxingGymAPIService, useValue: api }] });
  });

  async function lookup(data: ReturnType<typeof row>[], total: number) {
    api.listStudentsStudentsGet.mockReturnValue(of({ data, total }));
    return firstValueFrom(TestBed.inject(StudentLookupService).search(''));
  }

  it('is not truncated when every match was received, even if some are inactive', async () => {
    const result = await lookup([row(1), row(2, false), row(3, false)], 3);
    expect(result.options.map(o => o.id)).toEqual(['id-1']);
    expect(result.truncated).toBe(false);
  });

  it('is truncated when the API reports more matches than the rows received', async () => {
    expect((await lookup([row(1)], 5)).truncated).toBe(true);
  });

  it('is not truncated when the total equals a full page', async () => {
    const full = Array.from({ length: STUDENT_LOOKUP_LIMIT }, (_, i) => row(i + 1));
    expect((await lookup(full, STUDENT_LOOKUP_LIMIT)).truncated).toBe(false);
  });

  it('falls back to a full page as a sign of more matches when the total is missing', async () => {
    const full = Array.from({ length: STUDENT_LOOKUP_LIMIT }, (_, i) => row(i + 1));
    expect((await lookup(full, undefined as unknown as number)).truncated).toBe(true);
  });
});
