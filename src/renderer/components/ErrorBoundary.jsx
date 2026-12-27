import React from 'react'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.'
    }
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
          <Card className="w-full max-w-[460px] border-border shadow-md">
            <CardContent className="p-7 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
                <AlertTriangle size={22} />
              </div>
              <h2 className="m-0 mb-2 text-[19px] font-bold text-foreground">
                Something went wrong
              </h2>
              <p className="m-0 mb-5 text-[13px] text-muted-foreground">
                {this.state.errorMessage}
              </p>
              <Button onClick={() => window.location.reload()} className="gap-2">
                <RotateCw size={14} />
                <span>Reload Application</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      )
    }

    return this.props.children
  }
}
