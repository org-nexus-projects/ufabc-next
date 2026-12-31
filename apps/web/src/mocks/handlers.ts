import { http, HttpResponse } from 'msw';

import { archiveDownload, archives, componentPlan } from './archives';
import { enrollment, enrollments } from './enrollments';
import { historiesGraduations } from './performance';
import {
  comments,
  subject,
  subjectSearch,
  teacher,
  teacherSearch,
  teacherSummary,
} from './reviews';
import {
  classes,
  classesPage1,
  courseNames,
  courses,
  grades,
  overview,
  subjects,
  usage,
} from './stats';
import { user } from './users';

const baseUrl = import.meta.env.VITE_API_BASE_URL;

export const handlers = [
  http.get(`${baseUrl}/v2/archives`, () => HttpResponse.json(archives)),
  http.get(`${baseUrl}/v2/archives/*/download`, () =>
    HttpResponse.json(archiveDownload)
  ),
  http.get(`${baseUrl}/v2/components/*/plan`, () =>
    HttpResponse.json(componentPlan)
  ),
  http.post(`${baseUrl}/backoffice/token`, () => HttpResponse.json({})),
  http.get(`${baseUrl}/v2/users/me`, () => HttpResponse.json(user)),
  http.get(`${baseUrl}/v2/enrollments`, () => HttpResponse.json(enrollments)),
  http.get(`${baseUrl}/v2/enrollments/components`, () => HttpResponse.json([])),
  http.get(`${baseUrl}/v2/enrollments/*`, () => HttpResponse.json(enrollment)),
  http.get(`${baseUrl}/v2/teachers/*/reviews`, () =>
    HttpResponse.json(teacher)
  ),
  http.get(`${baseUrl}/v2/teachers/*/summary`, () =>
    HttpResponse.json(teacherSummary)
  ),
  http.get(`${baseUrl}/v2/subjects/*/reviews`, () =>
    HttpResponse.json(subject)
  ),
  http.get(`${baseUrl}/v2/comments`, () => HttpResponse.json(comments)),
  http.get(`${baseUrl}/v2/components/statistics/usage`, () =>
    HttpResponse.json(usage)
  ),
  http.get(`${baseUrl}/v2/components/statistics/courses`, () =>
    HttpResponse.json(courses)
  ),
  http.get(`${baseUrl}/v2/components/statistics/classes`, ({ request }) => {
    const url = new URL(request.url);
    if (url.searchParams.get('page') === '1') {
      return HttpResponse.json(classesPage1);
    }
    return HttpResponse.json(classes);
  }),
  http.get(`${baseUrl}/v2/components/statistics/overview`, () =>
    HttpResponse.json(overview)
  ),
  http.get(`${baseUrl}/v2/components/statistics/subjects`, () =>
    HttpResponse.json(subjects)
  ),
  http.get(`${baseUrl}/v2/courses`, () => HttpResponse.json(courseNames)),
  http.get(`${baseUrl}/v2/histories/graduations`, () =>
    HttpResponse.json(historiesGraduations)
  ),
  http.get(`${baseUrl}/v2/histories/distribution`, () =>
    HttpResponse.json(grades)
  ),
  http.get(`${baseUrl}/v2/teachers`, () => {
    return HttpResponse.json(teacherSearch);
  }),
  http.get(`${baseUrl}/v2/subjects`, () => HttpResponse.json(subjectSearch)),
  http.delete(`${baseUrl}/v2/users/me`, () => HttpResponse.json({})),
  http.post(`${baseUrl}/v2/users/me/confirmation`, () => HttpResponse.json({})),
  http.post(`${baseUrl}/v2/users/me/confirmation-email`, () =>
    HttpResponse.json({})
  ),
  http.post(`${baseUrl}/v2/users/me/google-link`, () => HttpResponse.json({})),
  http.post(`${baseUrl}/v2/users/recover`, () => HttpResponse.json({})),
  http.post(`${baseUrl}/v2/users/sign-up`, () => HttpResponse.json({})),
  http.post(`${baseUrl}/v2/comments`, () => HttpResponse.json({})),
  http.patch(`${baseUrl}/v2/comments/*`, () => HttpResponse.json({})),
  http.post(`${baseUrl}/v2/comments/*/reactions`, () => HttpResponse.json({})),
  http.delete(`${baseUrl}/v2/comments/*/reactions/*`, () =>
    HttpResponse.json({})
  ),
];
