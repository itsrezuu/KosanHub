pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    triggers {
        githubPush()
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Test') {
            steps {
                bat '''
                    @echo off
                    docker build --target test -t kosanhub-test:%BUILD_NUMBER% .
                    if errorlevel 1 exit /b 1
                '''
            }
        }

        stage('Build Image') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'kosanhub-dockerhub-credentials',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    bat '''
                        @echo off
                        docker build --target production ^
                          -t %DOCKERHUB_USER%/kosanhub:%BUILD_NUMBER% ^
                          -t %DOCKERHUB_USER%/kosanhub:latest .
                        if errorlevel 1 exit /b 1
                    '''
                }
            }
        }

        stage('Push Image') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'kosanhub-dockerhub-credentials',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    bat '''
                        @echo off

                        powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$env:DOCKERHUB_TOKEN | docker login --username $env:DOCKERHUB_USER --password-stdin; exit $LASTEXITCODE"
                        if errorlevel 1 exit /b 1

                        docker push %DOCKERHUB_USER%/kosanhub:%BUILD_NUMBER%
                        if errorlevel 1 exit /b 1

                        docker push %DOCKERHUB_USER%/kosanhub:latest
                        if errorlevel 1 exit /b 1
                    '''
                }
            }
        }

        stage('Deploy') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'kosanhub-dockerhub-credentials',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    ),
                    file(
                        credentialsId: 'kosanhub-env',
                        variable: 'ENV_FILE'
                    )
                ]) {
                    withEnv([
                        "DOCKERHUB_USERNAME=${env.DOCKERHUB_USER}",
                        "IMAGE_TAG=${env.BUILD_NUMBER}"
                    ]) {
                        bat '''
                            @echo off

                            if exist .env del /f /q .env

                            copy /Y "%ENV_FILE%" .env
                            if errorlevel 1 exit /b 1

                            docker compose pull app worker
                            if errorlevel 1 exit /b 1

                            docker compose up -d --remove-orphans
                            if errorlevel 1 exit /b 1
                        '''
                    }
                }
            }
        }

        stage('Smoke Test') {
            steps {
                bat '''
                    @echo off
                    setlocal EnableDelayedExpansion

                    echo ========================================
                    echo SMOKE TEST - KOSANHUB
                    echo ========================================

                    echo.
                    echo [1/4] Menentukan periode invoice...

                    for /f %%a in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM"') do set "PERIOD=%%a"

                    if not defined PERIOD (
                        echo ERROR: Gagal menentukan periode invoice.
                        exit /b 1
                    )

                    echo Periode: !PERIOD!

                    echo.
                    echo [2/4] Memeriksa health endpoint...

                    curl.exe -sS -o health_response.json -w "%%{http_code}" http://localhost:8000/health > health_status.txt

                    if errorlevel 1 (
                        echo ERROR: Health endpoint tidak dapat diakses.
                        exit /b 1
                    )

                    set /p HEALTH_CODE=<health_status.txt
                    echo HTTP Status: !HEALTH_CODE!

                    if not "!HEALTH_CODE!"=="200" (
                        echo ERROR: Health check gagal.
                        type health_response.json
                        exit /b 1
                    )

                    echo Health check berhasil.

                    echo.
                    echo [3/4] Mengambil kondisi awal worker...

                    docker logs kosanhub-worker-1 > worker_before.log 2>&1
                    if errorlevel 1 (
                        echo ERROR: Tidak dapat mengambil log worker.
                        exit /b 1
                    )

                    findstr /c:"GenerateMonthlyInvoicesJob" worker_before.log | findstr /c:"RUNNING" > worker_before_running.log
                    findstr /c:"GenerateMonthlyInvoicesJob" worker_before.log | findstr /c:"DONE" > worker_before_done.log

                    echo Mengirim request generate invoice...

                    curl.exe -sS -o invoice_response.json -w "%%{http_code}" -X POST -H "Accept: application/json" -H "Content-Type: application/json" -d "{\"period\":\"!PERIOD!\"}" http://localhost:8000/api/invoices/generate-monthly > invoice_status.txt

                    if errorlevel 1 (
                        echo ERROR: Request generate invoice gagal dikirim.
                        exit /b 1
                    )

                    set /p INVOICE_CODE=<invoice_status.txt
                    echo HTTP Status: !INVOICE_CODE!
                    type invoice_response.json
                    echo.

                    if not "!INVOICE_CODE!"=="202" (
                        echo ERROR: API tidak mengembalikan HTTP 202.
                        exit /b 1
                    )

                    echo Request generate invoice berhasil dimasukkan ke queue.

                    echo.
                    echo [4/4] Menunggu worker memproses job...

                    set "ATTEMPTS=0"

                    :wait_worker
                    docker logs kosanhub-worker-1 > worker_after.log 2>&1

                    if errorlevel 1 goto worker_retry

                    findstr /c:"GenerateMonthlyInvoicesJob" worker_after.log | findstr /c:"RUNNING" > worker_after_running.log
                    findstr /c:"GenerateMonthlyInvoicesJob" worker_after.log | findstr /c:"DONE" > worker_after_done.log

                    fc /b worker_before_running.log worker_after_running.log >nul
                    if not errorlevel 1 goto worker_retry

                    fc /b worker_before_done.log worker_after_done.log >nul
                    if not errorlevel 1 goto worker_retry

                    goto worker_success

                    :worker_retry
                    set /a ATTEMPTS+=1

                    if !ATTEMPTS! GEQ 12 goto worker_failed

                    echo Menunggu worker... Percobaan !ATTEMPTS!/12
                    ping -n 6 127.0.0.1 >nul
                    goto wait_worker

                    :worker_success
                    echo.
                    echo SUCCESS: Worker berhasil menjalankan dan menyelesaikan job invoice.
                    echo.
                    echo Log worker:
                    type worker_after.log

                    del health_response.json health_status.txt invoice_response.json invoice_status.txt worker_before.log worker_before_running.log worker_before_done.log worker_after.log worker_after_running.log worker_after_done.log 2>nul

                    exit /b 0

                    :worker_failed
                    echo.
                    echo ERROR: Worker tidak terdeteksi menyelesaikan job dalam 60 detik.
                    echo Periksa log worker dengan perintah:
                    echo docker logs --tail=100 kosanhub-worker-1

                    exit /b 1
                '''
            }
        }
    }

    post {
        success {
            echo 'Pipeline sukses: image telah di-push dan KosanHub berhasil di-deploy.'
        }

        failure {
            echo 'Pipeline gagal: periksa stage yang merah dan console log.'
        }

        always {
            bat '''
                @echo off
                if exist .env del /f /q .env
                docker logout >nul 2>&1
                exit /b 0
            '''
        }
    }
}
