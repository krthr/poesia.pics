/*
|--------------------------------------------------------------------------
| Scheduler
|--------------------------------------------------------------------------
|
| This file is used to define scheduled jobs. You can schedule jobs to run
| at specific intervals using cron expressions or duration strings.
|
*/

import app from '@adonisjs/core/services/app'
import ExpirePoemsJob from '#jobs/expire_poems_job'

app.ready(async () => {
  await ExpirePoemsJob.schedule({}).cron('*/15 * * * *').run()
})
