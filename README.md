# 맞춤법 빌런 잡기 (bokspelling)

| 주소 | 누가 |
|---|---|
| `https://aibbookk-arch.github.io/bokspelling/` | 모두. 학생은 이름과 비번으로, 선생님은 구글로 들어가요 |
| `https://aibbookk-arch.github.io/bokspelling/admin/` | 선생님만. 대결, 랭킹전, 학생 기록, 명단, 설정 |

- 명단과 비번은 '우리 선생님을 소개합니다'(저장소 `bokclass`)와 같이 써요. 한쪽에서 학생을 빼면 다른 쪽에서도 빠져요.
- 맞춤법 기록은 Firebase의 `spelling`, `rooms`, `games`에 따로 저장돼요. 저장 규칙은 `bokclass` 저장소의 `firestore.rules` 하나로 관리해요.
- 학생에게 나눠 주기 전에 **설정 → 설치 점검**에서 12개가 모두 통과하는지 확인해요.
- 백업 파일과 학생 이름을 이 저장소에 올리지 않아요.

## 고칠 때

- 문제는 `data.js`에 있어요. `{바른 표기|틀린 표기}`를 고치면 문제가 바뀌어요. 문장을 뺄 때는 줄을 지우지 말고 `-`를 `x-`로 바꿔요.
- 문제와 답이 공개 저장소에 있으니 성적에는 쓰지 않아요.
- 새로 올릴 때는 `version.json`, `shared/app.js`의 `VERSION`, 파일의 `?v=` 숫자를 함께 1 올려요.
