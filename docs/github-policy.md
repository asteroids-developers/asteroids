# Защита main

Настройки репозитория используют три активных ruleset.

| Правило | Требования | Исключения |
|---|---|---|
| [main-integrity](https://github.com/asteroids-developers/asteroids/rules/24071336) | PR, успешный `ci` от GitHub Actions, актуальная база, разрешённые обсуждения; запрет удаления и force push | Нет |
| [main-review](https://github.com/asteroids-developers/asteroids/rules/24071338) | Одно актуальное одобрение участника с Write, сброс при изменении diff | Только KalininVD, только при слиянии PR |
| [main-merge-owner](https://github.com/asteroids-developers/asteroids/rules/28343380) | Только KalininVD обновляет main через PR | KalininVD в режиме pull request |

CODEOWNERS запрашивает ревью у команды `seminar-reviewers`, когда PR готов
к ревью. Для автоматического выбора двух студентов владелец команды включает
в её настройках Code review → Auto assignment → 2 → Round robin.
Собственные PR
KalininVD можно сливать после успешного CI, используя персональное
исключение только из правила ревью.

GitHub выдаёт право обхода пользователю, выполняющему слияние, а не автору PR.
Поэтому технически KalininVD может обойти ревью и чужого PR. Правила
этого проекта разрешают применять исключение только к его собственным PR.
Обойти `main-integrity` это исключение не позволяет.

Используется squash merge. Ветки первоначальной разработки сохраняются
как примеры. CI запускается на GitHub-hosted runner через `pull_request`
и `push` в main; workflow имеет только права чтения и не использует секреты.

Настройки можно прочитать командой:

```sh
gh api repos/asteroids-developers/asteroids/rulesets
```

Документация GitHub:
[правила](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets),
[CODEOWNERS](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).
